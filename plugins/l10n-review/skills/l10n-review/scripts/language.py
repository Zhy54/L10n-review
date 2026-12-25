"""Localize trusted interface templates before any project data is loaded."""
import json,re
TOKEN=re.compile(r"[一-鿿][一-鿿，。：、？！·「」（）…； ]*")
def translate(assets,locale,page,code):
    labels={} if locale=='zh-CN' else json.loads((assets/(locale+'.json')).read_text(encoding='utf8'))
    brand={'en':'L10n Review', 'zh-CN':'L10n-译阅', 'zh-TW':'L10n-譯閱'}[locale]
    title=brand if locale=='en' else brand+' · L10n Review'
    def render(s):
        return TOKEN.sub(lambda m:labels.get(m[0],m[0]),s).replace('__REVIEW_TITLE__',title).replace('__REVIEW_BRAND__',brand)
    if locale=='zh-CN':labels['标疑']='存疑'
    page=render(page).replace('lang="zh-CN"',f'lang="{locale}"')
    page=page.replace('<!--LANG-->','<option value="en">English</option><option value="zh-CN">简体中文</option><option value="zh-TW">繁體中文</option>')
    builtins={k:labels.get(k,k) for k in ('主译','备选','输入文档','双语审阅','助手回复','我的修订')}
    return page,'const builtin='+json.dumps(builtins,ensure_ascii=False)+';\n'+render(code)
