"""중국어 음원 점검과 보정. 앱 실행이나 배포에는 필요 없다.

pip install sherpa-onnx lameenc numpy miniaudio pypinyin
SENSE_VOICE_DIR=<sense-voice 폴더> python scripts/check-audio-zh.py [묶음/전체]          받아쓴 결과가 다른 음원을 적는다
위 명령 끝에 fix (KOKORO_ZH_DIR 필요)          여섯 글자 이하인 음원의 첫머리 군소리를 잘라 다시 저장한다
모델: https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17.tar.bz2
"""
import importlib.util, json, os, re, subprocess, sys
import miniaudio, numpy as np, sherpa_onnx
from pypinyin import lazy_pinyin

spec = importlib.util.spec_from_file_location('make', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'make-audio-zh.py'))
make = importlib.util.module_from_spec(spec); spec.loader.exec_module(make)
d = os.environ['SENSE_VOICE_DIR'].rstrip('/\\') + '/'
rec = sherpa_onnx.OfflineRecognizer.from_sense_voice(model=d + 'model.int8.onnx', tokens=d + 'tokens.txt', num_threads=2, language='zh', use_itn=False)
han = lambda t: re.sub(r'[^\u4e00-\u9fff]', '', t)


def hear(x, rate):
    s = rec.create_stream(); s.accept_waveform(rate, x); rec.decode_stream(s)
    return s.result.text


def miss(text, heard):
    """성조를 뺀 병음끼리의 편집 거리"""
    a, b = lazy_pinyin(han(text)), lazy_pinyin(han(heard))
    row = list(range(len(b) + 1))
    for i, c in enumerate(a, 1):
        new = [i]
        for j, e in enumerate(b, 1):
            new.append(min(row[j] + 1, new[-1] + 1, row[j - 1] + (c != e)))
        row = new
    return row[-1]


def lead(x, rate):
    """짧은 말 앞에 붙는 군소리(0.2초 안에 났다가 꺼지는 유성음)가 끝나는 위치. 없으면 0"""
    n = rate // 100; loud = []; voiced = []
    for i in range(0, min(len(x) - 3 * n, 36 * n), n):
        w = x[i:i + 3 * n]; w = w - w.mean(); c = np.correlate(w, w, 'full')[len(w) - 1:]
        loud.append(float(np.sqrt((w ** 2).mean())))
        voiced.append(c[rate // 400:rate // 90].max() / (c[0] + 1e-9) > .6 and (np.diff(np.sign(w)) != 0).mean() < .12)
    on = next((i for i, (a, v) in enumerate(zip(loud, voiced)) if v and a > .04), None)
    if on is None or on > 12: return 0
    top = 0
    for i in range(on, min(on + 18, len(loud))):
        top = max(top, loud[i])
        if loud[i] < .45 * top and top < .25:
            while i + 1 < len(loud) and loud[i + 1] < loud[i]: i += 1
            return i * n + n
    return 0


def cut(x, at, rate):
    if not at: return x
    y = x[at:].copy(); k = min(len(y), rate // 100); y[:k] *= np.linspace(0, 1, k)
    return np.concatenate([np.zeros(rate // 25, np.float32), y / np.abs(y).max() * .85])


def fresh(jobs):
    """아직 커밋하지 않은 음원만 고른다"""
    old = set(subprocess.run(['git', '-C', make.ROOT, 'ls-files', 'public/audio'], capture_output=True, text=True, check=True).stdout.split())
    return [j for j in jobs if f'public/audio/{j[0]}.mp3' not in old]


if __name__ == '__main__':
    args = sys.argv[1:]; fix = 'fix' in args; shard, shards = map(int, next((a for a in args if '/' in a), '0/1').split('/'))
    jobs = json.loads(subprocess.run(['node', os.path.join(make.ROOT, 'scripts', 'clips.mjs'), 'zh'], capture_output=True, check=True).stdout)
    if 'new' in args: jobs = fresh(jobs)
    if fix: jobs = [j for j in jobs if 1 < len(han(j[2])) <= 6]
    jobs = jobs[shard::shards]; tts = make.load(2) if fix else None; errors = total = changed = 0
    for name, voice, text in jobs:
        path = os.path.join(make.OUT, name + '.mp3')
        if fix:
            best = None
            for speed in (make.SPEED, .8, 1):
                make.SPEED, keep = speed, make.SPEED
                x, rate = make.render(tts, voice, text); make.SPEED = keep
                at = lead(x, rate)
                for order, p in enumerate(([at] if at else []) + [0, rate * 6 // 100, rate // 10, rate * 14 // 100]):
                    score = (miss(text, hear(cut(x, p, rate), rate)), speed != keep, order)
                    if best is None or score < best[0]: best = (score, x, p, rate, speed)
                    if score[0] == 0: break
                if best[0][0] == 0: break
            score, x, p, rate, speed = best
            if p or speed != make.SPEED:
                changed += 1
                with open(path + '.tmp', 'wb') as f: f.write(make.mp3(cut(x, p, rate), rate))
                os.replace(path + '.tmp', path)
        a = miniaudio.decode(open(path, 'rb').read(), output_format=miniaudio.SampleFormat.FLOAT32, nchannels=1)
        heard = hear(np.frombuffer(a.samples, dtype=np.float32), a.sample_rate); k = miss(text, heard)
        errors += k; total += len(han(text))
        if k: print(voice, text, '→', heard, flush=True)
    print(f'음원 {len(jobs)}개, 음절 {total}개 가운데 {errors}개 다름, 보정 {changed}개', flush=True)
