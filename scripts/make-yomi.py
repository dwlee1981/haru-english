"""일본어 문장마다 읽기를 붙여 src/content/ja/yomi.txt에 쓴다. 앱 실행이나 배포에는 필요 없다.

pip install pyopenjtalk-plus
python scripts/make-yomi.py
형식: 단어는 |로 나누고, 한자 뒤에 [읽기], 소리가 다른 조사 뒤에 {わ}·{え}. 틀린 읽기는 FIX에 규칙을 더해 바로잡는다.
"""
import json,os,re,subprocess,sys
import pyopenjtalk
K='一-鿿々〇ヶ';KR=re.compile(f'[{K}]+')
NUM=set('〇一二三四五六七八九十百千万')
h=lambda s:''.join(chr(ord(c)-96) if 'ァ'<=c<='ヶ' and c!='ヶ' else c for c in s).replace('’','')
Z=str.maketrans({chr(i):chr(i+0xfee0) for i in range(33,127)})
D='(?<![〇一二三四五六七八九十百千万])'
FIX=[(r'辛(?=いもの|い$)','から'),(r'降(?=りそう)','ふ'),(r'辛(?=すぎた)','から'),(r'辛(?=い(?:料理|です))','から'),(r'(?<=片付ける)間','あいだ'),(r'(?<=一番)心(?=に)','こころ'),(r'(?<=全部)紙','かみ'),(r'背負','せお'),(r'市場(?=のせい|に問題)','しじょう'),(r'十分(?=と言え)','じゅうぶん'),(r'何(?=とも言え)','なん'),(r'(?<![二三四五六七八九])十日','とおか'),(r'二〇二四(?=年)','にせんにじゅうよ'),(r'二〇二三(?=年)','にせんにじゅうさん'),(r'二〇二五(?=年)','にせんにじゅうご'),(r'二〇一五(?=年)','にせんじゅうご'),(r'二〇一〇(?=年)','にせんじゅう'),(r'二〇八便',[('二','にー'),('〇','まる'),('八','はち'),('便','びん')]),(r'光太','こうた'),(r'(?<!魚)市場','いちば'),(r'主(?=担当)','しゅ'),(r'描(?=[いくきこ])','か'),(r'三(?=つ目)','みっ'),(r'南門',[('南','みなみ'),('門','もん')]),(r'三箱',[('三','み'),('箱','はこ')]),(r'(?<=四七)一九',[('一','いち'),('九','きゅう')]),(r'(?<=四七)九一',[('九','きゅう'),('一','いち')]),(r'(?<=〇一)九(?=二)','きゅう')]+[(d+'十分',[(d,r),('十','じゅっ'),('分','ぷん')]) for d,r in zip('二三四五六七八九','に さん よん ご ろく なな はち きゅう'.split())]+[ # (정규식, 읽기 또는 (조각,읽기) 목록)
 (r'十分(?=歩け|でしょう|だと|すぎ)|(?<=椅子で)十分','じゅうぶん'),
 (D+r'十分','じゅっぷん'),(r'(?<=[二三四五六七八九])十分',[('十','じゅっ'),('分','ぷん')]),
 (r'(?<=[十時])五分|'+D+r'五分',[('五','ご'),('分','ふん')]),
 (r'(?<=[十時])八分|'+D+r'八分',[('八','はっ'),('分','ぷん')]),
 (r'十五分',[('十','じゅう'),('五','ご'),('分','ふん')]),
 (r'何(?=と比べ|と比較)','なに'),(r'何曜日',[('何','なん'),('曜日','ようび')]),(r'何千人',[('何','なん'),('千','ぜん'),('人','にん')]),
 (r'何(?=で[すしは]|の|と[言お思]|て|だ|時|度|人|階|年|脚|ページ|番|号|分|泊|回|日|個|週|台|ですか|でしょう)','なん'),(r'何','なに'),
 (r'仁川','いんちょん'),(r'大邱','てぐ'),(r'釜山','ぷさん'),(r'夜市',[('夜','よ'),('市','いち')]),(r'鏡湖','かがみこ'),
 (r'先生方',[('先生','せんせい'),('方','がた')]),(r'搭乗口',[('搭乗','とうじょう'),('口','ぐち')]),
 (r'(?<=[のたるい])方(?=[にはがのとも]|」|、)','かた'),
 (r'(?<=を)開(?=い)','ひら'),(r'開(?=い)','あ'),(r'開(?=[きく])','あ'),
 (r'(?<=代わりに)入(?=れますか)|(?<=誰が)入(?=れますか)','はい'),
 (r'君','きみ'),(r'角','かど'),(r'(?<=分)着','ちゃく'),(r'(?<=分)発','はつ'),(r'その後(?=に)',[('後','あと')]),
 (r'辛(?=すぎた)','から'),(D+r'一日(?=までに返事|に配達)','ついたち'),(r'(?<=[のた])版|(?<=しい)版','はん'),
 (r'(?<=最近)家|(?<=普段)家|(?<=普段は)家','いえ'),(r'(?<=っと)間(?=を置)','ま'),(r'(?<=毎日)外','そと'),(r'(?<=ずつ)話','はなし'),
 (r'一杯','いっぱい'),(r'時の間','じのあいだ'),(r'誕生日ごと',[('誕生日','たんじょうび')]),(r'月末(?!で契)','げつまつ'),(r'(?<=今)月末','げつまつ'),
 (r'一時間',[('一','いち'),('時間','じかん')]),(r'預(?=[けか])','あず'),(r'駐車場代',[('駐車場','ちゅうしゃじょう'),('代','だい')]),
 (r'千本',[('千','せん'),('本','ぼん')]),(r'(?<=[五])百本',[('百','ひゃっ'),('本','ぽん')]),(r'表(?=。)','ひょう'),(r'二日間',[('二日','ふつか'),('間','かん')]),
 (r'片付','かたづ'),(r'会(?=いし)','あ'),(r'三日(?=かかる)','みっか'),(r'一通','いっつう'),
]
FIX=[(re.compile(a),b) for a,b in FIX]
def fixes(t):
    out={}
    for rx,b in FIX:
        for m in rx.finditer(t):
            s=m.start()
            parts=[(m.group(),b)] if isinstance(b,str) else b
            if isinstance(b,str) and not KR.fullmatch(m.group()): # 時の間
                a=m.group();parts=[('時','じ'),('間','あいだ')] if a=='時の間' else 0/0
            p=s
            for w,r in parts:
                p=t.index(w,p)
                if not any(i in out or any(x<=i<x+len(o[0]) for x,o in out.items()) for i in range(p,p+len(w))): out[p]=(w,r)
                p+=len(w)
    return out
def numread(read,pron):
    read,pron=h(read),h(pron)
    if len(read)!=len(pron): return pron
    return ''.join(r if p=='ー' else p for r,p in zip(read,pron))
warn=[]
def toks(t):
    fs=pyopenjtalk.run_frontend(t);z=t.translate(Z);out=[];p=0;i=0
    fs=[f for f in fs if f['string']]
    while i<len(fs):
        s=fs[i]['string']
        while p<len(z) and z[p] in ' \u3000' : out.append((t[p],'',''  ,'空白',''));p+=1
        if z.startswith(s,p):
            out.append((t[p:p+len(s)],fs[i]['read'],fs[i]['pron'],fs[i]['pos'],fs[i]['pos_group1']));p+=len(s);i+=1
        elif fs[i]['pos']=='記号' : out.append((t[p],'','','記号',''));p+=1;i+=1
        else: # 숫자처럼 표기가 바뀐 곳: 다음에 맞는 토큰까지 묶는다
            j=i+1;r=h(numread(fs[i]['read'],fs[i]['pron']))
            while j<len(fs):
                q=-1
                if fs[j]['pos_group1']!='数' and fs[j]['pos']!='記号': q=z.find(fs[j]['string'],p)
                elif fs[j]['pos']=='記号': q=next((k for k in range(p,len(z)) if z[k] in '。、：）（？'),-1)
                if q>=0 and q-p<=8: break
                r+=h(numread(fs[j]['read'],fs[j]['pron']));j+=1
            else: q=len(z)
            out.append((t[p:q],r,r,'名詞','数'));p=q;i=j
    if p<len(t): out.append((t[p:],'','','記号',''))
    return out
def align(w,r):
    rx='';runs=[]
    for m in re.finditer(f'([{K}]+)|([^{K}]+)',w):
        if m[1]: rx+='(.+?)';runs.append((m.start(),m[1]))
        else: rx+=re.escape(h(m[2]))
    m=re.fullmatch(rx,r)
    return m and [(a,b,m[i+1]) for i,(a,b) in enumerate(runs)]
def make(t):
    fx=fixes(t);out=[];p=0;prev=None
    base={} # 위치 → (한자, 읽기)
    tk=toks(t)
    pos=0;cuts=[]
    for k,(w,r,pr,ps,g) in enumerate(tk):
        nx=tk[k+1] if k+1<len(tk) else None
        num=g=='数' or (k and tk[k-1][4]=='数' and g=='接尾') or w[0] in NUM
        rr=numread(r,pr) if num and KR.search(w) else h(r)
        if KR.search(w):
            if KR.fullmatch(w): al=[(0,w,rr)]
            else: al=align(w,rr)
            if al is None: warn.append(('정렬',w,rr,t));al=[]
            for a,b,c in al: base[pos+a]=(b,c)
        if ps!='記号' and len(r)==len(pr.replace('’','')):
            hp=h(pr);hr=h(r);suf=0
            for j in range(1,len(w)+1): # 끝에서부터 가나가 이어지는 동안 발음을 맞춰 본다
                if j>len(hr) or h(w[-j])!=hr[-j]: break
                if (hr[-j],hp[-j]) in(('は','わ'),('へ','え')): base[pos+len(w)-j]=(w[-j],hp[-j])
        # 단어 경계
        att=False
        if k:
            q=tk[k-1]
            if ps=='記号' or q[3]=='記号' or ps=='空白' or q[3]=='空白': att=False
            elif ps=='助動詞': att=not(w in('です','だ','でし','でしょ','だろ','なら','だっ','な','じゃ') and q[3] not in('動詞','助動詞'))
            elif ps=='助詞' and g=='接続助詞' and w in('て','で','ば','ても','でも','ちゃ','たら','たり'): att=q[3] in('動詞','助動詞','形容詞')
            elif ps=='動詞' and g in('非自立','接尾'): att=w[0] not in 'いくみおあだし' or q[3]=='動詞' and g=='接尾'
            elif ps=='名詞' and g=='接尾': att=True
            elif q[4]=='数' and (g=='数' or w[0] in NUM): att=True
            elif q[3]=='接頭詞': att=True
        cuts.append((pos,att,ps));pos+=len(w)
    # 바로잡은 읽기 반영
    for a,(w,r) in sorted(fx.items()):
        for b in [b for b in base if b<a+len(w) and b+len(base[b][0])>a]:
            bw,br=base.pop(b)
            if b<a: # 앞부분이 남는다
                rest=bw[:a-b];rr=br[:-len(r)] if br.endswith(r) else None
                x=RD.get(rest) or rr
                if not x: warn.append(('앞',bw,w,t))
                else: base[b]=(rest,x)
            if b+len(bw)>a+len(w):
                rest=bw[a+len(w)-b:];x=RD.get(rest) or (br[len(r):] if br.startswith(r) else None)
                if not x: warn.append(('뒤',bw,w,t))
                else: base[a+len(w)]=(rest,x)
        base[a]=(w,r)
    out=''
    starts={a for a,att,ps in cuts if not att}
    i=0
    while i<len(t):
        if i in starts and out and not out.endswith('|'): out+='|'
        if i in base:
            b,r=base[i]
            # 한자 덩어리 안에서 단어가 갈리면 표시만 뒤로 미룬다
            out+=b+('{'+r+'}' if b in 'はへ' and len(b)==1 else '['+r+']');i+=len(b)
        else:
            if KR.match(t[i]) : warn.append(('읽기 없음',t[i],'',t))
            out+=t[i];i+=1
    out=out.replace('は直通[','は{わ}|直通[').replace('翔[しょう]は','翔[しょう]|は{わ}').replace('のは直通','の|は直通').replace('ミン|ホ|','ミンホ|')
    return re.sub(r'\|(?=[。、？！」』）…・])','',out)
RD={'〇':'まる','南':'みなみ','門':'もん','分':'ふん','十':'じゅう','代':'だい','育':'そだ','後':'ご','人':'にん','時':'じ','前':'まえ','中':'ちゅう','間':'かん','今':'こん','市':'し','二':'に','三':'さん'}
if __name__=='__main__':
    ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    T=json.loads(subprocess.run(['node',os.path.join(ROOT,'scripts','clips.mjs'),'ja','texts'],capture_output=True,check=True).stdout)
    O=[make(t) for t in T]
    for t,o in zip(T,O):
        if re.sub(r'\[[^]]*\]|\{[^}]*\}|\|','',o)!=t: warn.append(('다름',o,'',t))
    open(os.path.join(ROOT,'src','content','ja','yomi.txt'),'w',encoding='utf8',newline='\n').write('\n'.join(O)+'\n')
    for x in warn: print('확인 필요:',*x)
    print(f'문장 {len(O)}개, 확인 필요 {len(warn)}개')
