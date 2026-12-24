"""일본어 음원 점검. 받아쓴 결과를 읽기로 바꿔 수업의 읽기와 비교한다. 앱 실행이나 배포에는 필요 없다.

pip install sherpa-onnx numpy miniaudio pyopenjtalk-plus
SENSE_VOICE_DIR=<sense-voice 폴더> python scripts/check-audio-ja.py [묶음/전체]          모델 주소는 check-audio-zh.py에 있다
"""
import difflib, json, os, re, subprocess, sys
import miniaudio, numpy as np, pyopenjtalk, sherpa_onnx

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
d = os.environ['SENSE_VOICE_DIR'].rstrip('/\\') + '/'
rec = sherpa_onnx.OfflineRecognizer.from_sense_voice(model=d + 'model.int8.onnx', tokens=d + 'tokens.txt', num_threads=1, language='ja', use_itn=False)
O, E = 'おこそとのほもよろをごぞどぼぽょ', 'えけせてねへめれげぜでべぺぇ'


def flat(s):
    """가나만 남기고 긴소리와 같은 소리의 표기 차이를 지운다"""
    s = ''.join(chr(ord(c) - 96) if 'ァ' <= c <= 'ヶ' else c for c in s)
    s = re.sub(r'[^ぁ-んー]', '', s).replace('を', 'お').replace('づ', 'ず').replace('ぢ', 'じ')
    s = re.sub(f'(?<=[{O}])[うおー]', '', s)
    return re.sub(f'(?<=[{E}])[いえー]', '', s).replace('ー', '')


def readings():
    out = {}
    for line in open(os.path.join(ROOT, 'src/content/ja/yomi.txt'), encoding='utf8').read().split('\n'):
        out[re.sub(r'\[[^]]*\]|\{[^}]*\}|\|', '', line)] = re.sub(r'[一-鿿々〇ヶ]+\[([^]]*)\]|.\{([^}]*)\}', lambda m: m[1] or m[2], line)
    return out


if __name__ == '__main__':
    shard, shards = map(int, (sys.argv[1] if len(sys.argv) > 1 else '0/1').split('/'))
    jobs = json.loads(subprocess.run(['node', os.path.join(ROOT, 'scripts', 'clips-ja.mjs')], capture_output=True, check=True).stdout)[shard::shards]
    yomi = readings(); differ = 0
    for name, voice, text in jobs:
        a = miniaudio.decode(open(os.path.join(ROOT, 'public/audio', name + '.mp3'), 'rb').read(), output_format=miniaudio.SampleFormat.FLOAT32, nchannels=1)
        s = rec.create_stream(); s.accept_waveform(a.sample_rate, np.frombuffer(a.samples, dtype=np.float32)); rec.decode_stream(s)
        want, got = flat(yomi.get(text, text)), flat(pyopenjtalk.g2p(s.result.text, kana=True) if s.result.text else '')
        if want != got:
            differ += 1
            print(f'{difflib.SequenceMatcher(None, want, got, False).ratio():.2f}', name, voice, text, '→', s.result.text, f'({want} / {got})', flush=True)
    print(f'음원 {len(jobs)}개 가운데 {differ}개 다름', flush=True)
