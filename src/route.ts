/** 화면 주소는 # 뒤에 둔다. 서버 설정 없이 어느 주소로 열어도 같은 파일이 열린다. */
export const go = (path: string) => { location.hash = path }
