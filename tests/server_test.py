import sys
import os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'mock-server'))
from fastapi.testclient import TestClient
import server
c = TestClient(server.app)
text = "엄마는 김영희이고 부산시 해운대구 우동에 살아요. 연락처는 010-1234-5678 이에요!\n이메일 a@b.com 😀 홍길동"
r = c.post('/analyze', json={'text': text, 'platform': 'tistory'})
print(r.status_code)
j = r.json()
for d in j['detections']:
    assert text.encode('utf-16-le')  # sanity
    u = text.encode('utf-16-le')
    seg = u[d['start']*2:d['end']*2].decode('utf-16-le')
    print(d['type'], d['text'], d['start'], d['end'], 'OK' if seg == d['text'] else 'MISMATCH', d['source'])
print(j['sentences'])
print('413', c.post('/analyze', json={'text': 'a'*10001, 'platform': 'x'}).status_code)
r = c.post('/analyze', json={'text': 123})
print('422', r.status_code, r.text)
print(c.get('/health').json(), c.get('/demo').status_code)
