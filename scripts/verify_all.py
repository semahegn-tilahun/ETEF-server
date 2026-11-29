import urllib.request, urllib.parse, json, http.cookiejar

print('========================================')
print('1. VERIFYING ALL FRONTEND ROUTES')
print('========================================')
routes = [
    '/',
    '/about',
    '/services',
    '/services/advocacy-lobby',
    '/contact',
    '/faq',
    '/documents',
    '/news',
    '/partners',
    '/partnership',
    '/vacancies',
    '/gallery',
    '/membership',
    '/blogs',
    '/promotion',
    '/signin',
    '/admin',
    '/any-unmatched-url'
]

for r in routes:
    url = 'http://localhost:5173' + r
    res = urllib.request.urlopen(url, timeout=3)
    content = res.read().decode('utf-8', errors='ignore')
    print(f'ROUTE {res.status} OK: {url} ({len(content)} bytes)')

print('\n========================================')
print('2. VERIFYING PROXIED BACKEND APIS')
print('========================================')
endpoints = [
    '/api/v1/health',
    '/api/v1/content',
    '/api/v1/settings',
    '/api/v1/faqs',
    '/api/v1/vacancies',
    '/api/v1/news',
    '/api/v1/partners',
    '/api/v1/gallery/albums',
    '/api/v1/hero'
]

for ep in endpoints:
    url = 'http://localhost:5173' + ep
    r = urllib.request.urlopen(url, timeout=3)
    data = json.loads(r.read().decode())
    print(f'API {r.status} OK: {ep} -> {list(data.keys())}')

print('\n========================================')
print('3. VERIFYING ADMIN LOGIN & PROTECTED APIS')
print('========================================')
cj = http.cookiejar.CookieJar()
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))

login_req = urllib.request.Request(
    'http://localhost:5173/api/v1/auth/login',
    data=json.dumps({'email': 'admin@etef.et', 'password': 'Admin@ETEF2026!'}).encode(),
    headers={'Content-Type': 'application/json'}
)
res = opener.open(login_req)
login_data = json.loads(res.read().decode())
csrf = login_data['csrfToken']
user_name = login_data['user']['fullName']
user_role = login_data['user']['role']
print(f'ADMIN LOGIN: {res.status} OK (User: {user_name}, Role: {user_role})')

admin_eps = [
    '/api/v1/admin/faqs',
    '/api/v1/admin/vacancies',
    '/api/v1/admin/news',
    '/api/v1/admin/settings',
    '/api/v1/admin/content',
    '/api/v1/admin/applications',
    '/api/v1/admin/hero-slides',
    '/api/v1/admin/partners'
]

for ep in admin_eps:
    req = urllib.request.Request('http://localhost:5173' + ep, headers={'X-CSRF-Token': csrf})
    r = opener.open(req)
    data = json.loads(r.read().decode())
    print(f'PROTECTED {r.status} OK: {ep}')

print('\n========================================')
print('4. VERIFYING ALL REAL-TIME DOWNLOADS')
print('========================================')
downloads = [
    '/form.docx',
    '/ETEF_Registration_Form.docx',
    '/ETEF-Membership-Form.pdf',
    '/downloads/' + urllib.parse.quote('ቅጽ.doc'),
    '/downloads/' + urllib.parse.quote('ቅጽ.docx'),
    '/downloads/ETEF_Membership_Registration_Form.doc',
    '/documents/Labor_Proclamation_1156_2019.pdf',
    '/documents/Commercial_Transport_Directive_45.pdf',
    '/documents/Occupational_Safety_Guidelines.pdf',
    '/documents/Axle_Load_Limits_Standard.pdf',
    '/documents/ETEF_Fuel_Tariff_Position_Paper.pdf',
    '/documents/Tripartite_Social_Dialogue_Declaration.pdf',
    '/documents/ETEF_Constitution_Charter.pdf',
    '/documents/ETEF_Constitution_Bylaws.pdf',
    '/documents/ETEF_Membership_Guidelines_Dues.pdf',
    '/documents/ETEF_Membership_Registration_Form.pdf',
    '/documents/Annual_Fleet_Safety_Report_2022.pdf',
    '/documents/ETEF_Transport_Statistical_Bulletin_2023.pdf'
]

for d in downloads:
    url = 'http://localhost:5173' + d
    res = urllib.request.urlopen(url, timeout=3)
    data = res.read()
    ct = res.headers.get('Content-Type')
    print(f'DOWNLOAD {res.status} OK: {d} ({len(data)} bytes, {ct})')

print('\n========================================')
print('ALL TESTS PASSED SUCCESSFULLY!')
print('========================================')
