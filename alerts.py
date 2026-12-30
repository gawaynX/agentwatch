"""Run once per minute in a separate service with operator-only Telegram credentials."""
import json,os,time,urllib.request
from pathlib import Path
def changes(data,now,old):
    if not data or not data['connected'] or not -15 <= now-data['at']/1000<100:
        return set(old)|{'Monitor'}
    return {x['tag'] for x in data['agents'] if x['owned'] and
        (x['status']=='offline' or (x['status']=='unknown' and now-x['created']/1000>600)
         or (x['tag'] in old and x['status']!='online'))}
if __name__=='__main__':
    path=Path('delivery.json')
    old=json.loads(path.read_text()) if path.exists() else {}
    try:data=json.loads(Path('/var/www/agentwatch/data/status.json').read_text())
    except (OSError,ValueError):data=None
    now=time.time()
    active=changes(data,now,old)
    due={k for k in active if now-old.get(k,0)>43200}
    resolved=set(old)-active
    if due or resolved:
        msg=['AgentWatch']+['Bitte prüfen · '+k for k in sorted(due)]+['Wieder erreichbar · '+k for k in sorted(resolved)]
        c=Path(os.environ['CREDENTIALS_DIRECTORY'])
        try:
            req=urllib.request.Request('https://api.telegram.org/bot'+(c/'telegram').read_text().strip()+'/sendMessage',json.dumps(dict(chat_id=int((c/'chat').read_text()),text='\n'.join(msg),protect_content=True)).encode(),{'Content-Type':'application/json'})
            with urllib.request.urlopen(req,timeout=10) as r:
                if not json.load(r)['ok']:raise ValueError()
        except Exception:raise SystemExit('Alert pending')
        Path('delivery.new').write_text(json.dumps({k:now if k in due else old[k] for k in active}))
        Path('delivery.new').replace(path)
