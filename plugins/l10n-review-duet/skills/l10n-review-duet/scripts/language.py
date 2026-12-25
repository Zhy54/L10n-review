"""Localize trusted interface templates before any project data is loaded."""
import json,re
TOKEN=re.compile(r"[一-鿿][一-鿿，。：、？！·「」（）…； ]*")
def translate(assets,locale,page,code):
    labels={} if locale=='zh-CN' else json.loads((assets/(locale+'.json')).read_text(encoding='utf8'))
    brand={'en':'L10n Review Duet', 'zh-CN':'L10n-对页', 'zh-TW':'L10n-對頁'}[locale]
    title=brand if locale=='en' else brand+' · L10n Review Duet'
    def render(s):
        return TOKEN.sub(lambda m:labels.get(m[0],m[0]),s).replace('__REVIEW_TITLE__',title).replace('__REVIEW_BRAND__',brand)
    if locale=='zh-CN':labels['标疑']='存疑'
    page=render(page).replace('lang="zh-CN"',f'lang="{locale}"')
    page=page.replace('<!--LANG-->','<option value="en">English</option><option value="zh-CN">简体中文</option><option value="zh-TW">繁體中文</option>')
    builtins={k:labels.get(k,k) for k in ('主译','备选','输入文档','双语审阅','助手回复','我的修订')}
    if locale!='zh-CN':
        names=json.loads((assets/('joint.'+locale+'.json')).read_text(encoding='utf8'))
        builtins.update({key:names[key] for key in ('明确','应改','待核','程序','首轮','简繁联合审校')})
        builtins['三语联合审校']=names['简繁联合审校']
        builtins['原译']='Original' if locale=='en' else '原譯'
    return page,'const builtin='+json.dumps(builtins,ensure_ascii=False)+';\n'+render(code)

def paired_ui(assets,locale,template):
    # Only translate the trusted UI template. Manuscripts and project state are separate.
    brand={'en':'L10n Review Duet','zh-CN':'L10n-对页','zh-TW':'L10n-對頁'}[locale]
    title=brand if locale=='en' else brand+' · L10n Review Duet'
    if locale!='zh-CN':
        names=json.loads((assets/('joint.'+locale+'.json')).read_text(encoding='utf8'))
        template=TOKEN.sub(lambda m:names[m[0]],template)
    return template.replace('__REVIEW_TITLE__',title).replace('__REVIEW_BRAND__',brand)
