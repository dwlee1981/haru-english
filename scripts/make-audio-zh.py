"""중국어 수업 음원 생성. 이미 있는 파일은 건너뛴다. 앱 실행이나 배포에는 필요 없다.

pip install sherpa-onnx lameenc numpy pyworld-prebuilt
KOKORO_ZH_DIR=<kokoro-multi-lang-v1_1 폴더> python scripts/make-audio-zh.py [묶음/전체]
모델(Apache-2.0): https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-multi-lang-v1_1.tar.bz2
"""
import json, os, subprocess, sys
import lameenc, numpy as np, sherpa_onnx

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'audio')
VOICES = {'f': int(os.environ.get('ZH_F', 3)), 'm': int(os.environ.get('ZH_M', 58))}  # zf_001, zm_009
SPEED = 0.88
# 한 글자만 읽히면 성조가 흐려진다. 성조 예시는 높낮이(Hz)를 직접 정한다 (pip install pyworld-prebuilt)
TONES = {'妈': [285, 285, 285], '麻': [200, 215, 250, 310], '马': [215, 180, 165, 170, 215], '骂': [330, 300, 230, 165]}


def load(threads):
    d = os.environ['KOKORO_ZH_DIR'].rstrip('/\\') + '/'
    model = sherpa_onnx.OfflineTtsKokoroModelConfig(
        model=d + 'model.onnx', voices=d + 'voices.bin', tokens=d + 'tokens.txt', data_dir=d + 'espeak-ng-data',
        dict_dir=d + 'dict', lexicon=f'{d}lexicon-us-en.txt,{d}lexicon-zh.txt')
    return sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(
        model=sherpa_onnx.OfflineTtsModelConfig(kokoro=model, num_threads=threads),
        rule_fsts=','.join(d + f for f in ['date-zh.fst', 'number-zh.fst', 'phone-zh.fst']), max_num_sentences=1))


def render(tts, voice, text):
    # 쉼표 뒤의 '好吗' 앞에는 군소리가 붙으므로 이어 읽힌다
    said = text.replace('，好吗', '好吗')
    said = said if text[-1] in '。？！' else said + '。'
    a = tts.generate(said, sid=VOICES[voice], speed=SPEED)
    x, rate = np.asarray(a.samples, dtype=np.float32), a.sample_rate
    if text in TONES:
        import pyworld
        y = x.astype(np.float64); f0, at = pyworld.harvest(y, rate, f0_floor=90, f0_ceil=500)
        on = np.flatnonzero(f0 > 0); goal = np.zeros_like(f0)
        goal[on[0]:on[-1] + 1] = np.interp(np.linspace(0, 1, on[-1] + 1 - on[0]), np.linspace(0, 1, len(TONES[text])), TONES[text])
        x = pyworld.synthesize(goal, pyworld.cheaptrick(y, f0, at, rate), pyworld.d4c(y, f0, at, rate), rate).astype(np.float32)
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
    jobs = json.loads(subprocess.run(['node', os.path.join(ROOT, 'scripts', 'clips.mjs'), 'zh'], capture_output=True, check=True).stdout)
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
