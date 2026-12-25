"""일본어 수업 음원 생성. 이미 있는 파일은 건너뛴다. 앱 실행이나 배포에는 필요 없다.

pip install voicevox_core(0.17, GitHub 배포본) pyopenjtalk-plus lameenc numpy
VOICEVOX_DIR=<onnxruntime과 n0.vvm이 든 폴더> python scripts/make-audio-ja.py [묶음/전체]
음성: VOICEVOX Nemo (여성 1, 남성 2). 'VOICEVOX Nemo' 표기가 필요하다. https://voicevox.hiroshiba.jp/nemo/term/
엔진이 잘못 읽는 문장은 speak-ja.json에 읽힐 글을 따로 적어 둔다.
"""
import glob, io, json, os, subprocess, sys, wave
import lameenc, numpy as np, pyopenjtalk
from voicevox_core.blocking import Onnxruntime, OpenJtalk, Synthesizer, VoiceModelFile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'audio')
VOICES = {'f': 10005, 'm': 10000}
SPEED = 0.94
SPEAK = json.load(open(os.path.join(ROOT, 'scripts', 'speak-ja.json'), encoding='utf8'))


def load(threads):
    d = os.environ['VOICEVOX_DIR']
    ort = Onnxruntime.load_once(filename=glob.glob(d + '/**/*onnxruntime*.dll', recursive=True)[0])
    dic = next(p for p in glob.glob(os.path.dirname(pyopenjtalk.__file__) + '/*dic*') if os.path.isdir(p))
    s = Synthesizer(ort, OpenJtalk(dic), cpu_num_threads=threads)
    with VoiceModelFile.open(glob.glob(d + '/**/n0.vvm', recursive=True)[0]) as m:
        s.load_voice_model(m)
    return s


def render(tts, voice, text):
    q = tts.create_audio_query(SPEAK.get(text, text), VOICES[voice])
    q.speed_scale = SPEED
    with wave.open(io.BytesIO(tts.synthesis(q, VOICES[voice]))) as w:
        rate = w.getframerate()
        x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
    loud = np.flatnonzero(np.abs(x) > 0.01)
    if not len(loud):
        raise RuntimeError('소리가 비어 있습니다: ' + text)
    # 앞뒤 무음을 줄이고 음량을 맞춘다
    x = x[max(0, loud[0] - int(rate * 0.06)):loud[-1] + int(rate * 0.18)]
    return x / np.abs(x).max() * 0.85, rate


def mp3(x, rate):
    enc = lameenc.Encoder()
    enc.set_bit_rate(48); enc.set_in_sample_rate(rate); enc.set_channels(1); enc.set_quality(2); enc.silence()
    return bytes(enc.encode((x * 32767).astype(np.int16).tobytes()) + enc.flush())


if __name__ == '__main__':
    shard, shards = map(int, (sys.argv[1] if len(sys.argv) > 1 else '0/1').split('/'))
    jobs = json.loads(subprocess.run(['node', os.path.join(ROOT, 'scripts', 'clips.mjs'), 'ja'], capture_output=True, check=True).stdout)
    todo = [j for i, j in enumerate(jobs) if i % shards == shard and not os.path.exists(os.path.join(OUT, j[0] + '.mp3'))]
    print(f'전체 {len(jobs)}개, 이번 작업 {len(todo)}개', flush=True)
    if todo:
        tts = load(max(1, (os.cpu_count() or 4) * 3 // 4 // shards))
        for n, (name, voice, text) in enumerate(todo, 1):
            path = os.path.join(OUT, name)
            with open(path + '.tmp', 'wb') as f:
                f.write(mp3(*render(tts, voice, text)))
            os.replace(path + '.tmp', path + '.mp3')
            if n % 100 == 0:
                print(n, flush=True)
    print('완료', flush=True)
