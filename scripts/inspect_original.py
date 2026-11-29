import docx

path = r"C:\Users\TEDDY COMPUTER\.gemini\antigravity\brain\75f48378-7f87-485f-8433-75df94331dc4\.user_uploaded\media_1795947197147_c28512d7.docx"
doc = docx.Document(path)
for i, p in enumerate(doc.paragraphs):
    print(f"P{i:02d}: text={repr(p.text)}")
    for j, r in enumerate(p.runs):
        print(f"    R{j}: {repr(r.text)} font={r.font.name} size={r.font.size} bold={r.bold}")
