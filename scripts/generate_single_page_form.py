import docx
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
import subprocess, os, base64, shutil

def generate_single_page_docx():
    doc = docx.Document()
    
    # Exact single A4 Page setup (8.27 in x 11.69 in)
    for section in doc.sections:
        section.page_width = Inches(8.27)
        section.page_height = Inches(11.69)
        section.top_margin = Inches(0.4)
        section.bottom_margin = Inches(0.4)
        section.left_margin = Inches(0.55)
        section.right_margin = Inches(0.55)
        
        # Professional Header
        header = section.header
        hp = header.paragraphs[0]
        hp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        hp.paragraph_format.space_after = Pt(0)
        hrun = hp.add_run("የኢትዮጵያ ትራንስፖርት አሠሪዎች ፌዴሬሽን (ETEF) | Ref: ETEF/MEM/REG-001")
        hrun.font.name = "Nyala"
        hrun.font.size = Pt(8)
        hrun.font.color.rgb = RGBColor(120, 130, 145)

        # Professional Footer
        footer = section.footer
        fp = footer.paragraphs[0]
        fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
        fp.paragraph_format.space_before = Pt(0)
        fp.paragraph_format.space_after = Pt(0)
        frun = fp.add_run("አድራሻ፡ ሻገር ሲቲ ሕንፃ 3ኛ ፎቅ ቢሮ ቁጥር 301፣ ቃሊቲ፣ አዲስ አበባ | ስልክ፡ +251 980 724 573 | ኢ-ሜይል፡ etef@etef.org.et | www.etef.org.et\n"
                          "በኢፌዲሪ የሥራና ክህሎት ሚኒስቴር በአዋጅ ቁጥር 1156/2011 መሠረት የተመዘገበ ይፋዊ አሠሪዎች ፌዴሬሽን · Single A4 Page Registration Form")
        frun.font.name = "Nyala"
        frun.font.size = Pt(7.5)
        frun.font.color.rgb = RGBColor(100, 115, 130)

    # HEADER IN BODY (Logo Left + Title Right)
    header_table = doc.add_table(rows=1, cols=2)
    header_table.alignment = WD_TABLE_ALIGNMENT.CENTER
    header_table.autofit = False
    header_table.rows[0].cells[0].width = Inches(0.9)
    header_table.rows[0].cells[1].width = Inches(6.25)

    logo_path = os.path.abspath("client/public/images/etef_logo_round.png")
    cell_logo = header_table.cell(0, 0)
    cell_logo.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
    pl = cell_logo.paragraphs[0]
    pl.alignment = WD_ALIGN_PARAGRAPH.LEFT
    pl.paragraph_format.space_before = Pt(0)
    pl.paragraph_format.space_after = Pt(0)
    if os.path.exists(logo_path):
        pl.add_run().add_picture(logo_path, width=Inches(0.8))

    cell_title = header_table.cell(0, 1)
    cell_title.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
    pt = cell_title.paragraphs[0]
    pt.alignment = WD_ALIGN_PARAGRAPH.LEFT
    pt.paragraph_format.space_before = Pt(0)
    pt.paragraph_format.space_after = Pt(0)
    pt.paragraph_format.line_spacing = 1.15
    
    r1 = pt.add_run("የኢትዮጵያ ትራንስፖርት አሠሪዎች ፌዴሬሽን\n")
    r1.font.name = "Nyala"
    r1.font.size = Pt(13)
    r1.font.bold = True
    r1.font.color.rgb = RGBColor(0, 21, 138)

    r2 = pt.add_run("ETHIOPIAN TRANSPORT EMPLOYERS' FEDERATION\n")
    r2.font.name = "Calibri"
    r2.font.size = Pt(9)
    r2.font.bold = True
    r2.font.color.rgb = RGBColor(30, 45, 90)

    r3 = pt.add_run("በኢፌዲሪ የሥራና ክህሎት ሚኒስቴር በአዋጅ ቁጥር 1156/2011 መሠረት የተመዘገበ ይፋዊ አሠሪዎች ፌዴሬሽን")
    r3.font.name = "Nyala"
    r3.font.size = Pt(8)
    r3.font.color.rgb = RGBColor(100, 115, 130)

    # Blue Rule
    p_rule = doc.add_paragraph()
    p_rule.paragraph_format.space_before = Pt(2)
    p_rule.paragraph_format.space_after = Pt(4)
    r_rule = p_rule.add_run("―" * 70)
    r_rule.font.size = Pt(8)
    r_rule.font.color.rgb = RGBColor(0, 21, 138)

    # Document Title
    p_doc_title = doc.add_paragraph()
    p_doc_title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_doc_title.paragraph_format.space_before = Pt(0)
    p_doc_title.paragraph_format.space_after = Pt(6)
    r_dt = p_doc_title.add_run("የትራንስፖርት ድርጅቶች የአባልነት መሙያ ቅጽ")
    r_dt.font.name = "Nyala"
    r_dt.font.size = Pt(12)
    r_dt.font.bold = True
    r_dt.font.color.rgb = RGBColor(0, 21, 138)

    # EXACT CONTENT LINES
    def add_line(text, bold=False, space_after=3, font_size=9.5):
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(space_after)
        p.paragraph_format.line_spacing = 1.2
        r = p.add_run(text)
        r.font.name = "Nyala"
        r.font.size = Pt(font_size)
        if bold:
            r.font.bold = True
            r.font.color.rgb = RGBColor(0, 21, 138)
        return p

    add_line("የአክሲዮን ማኅበሩ/ትራንስፖርት ድርጅቱ ስም ---------------------------------------------------------------------------------")
    add_line("አድራሻ ክልል ----------------------------------------     ከተማ ----------------------------------------")
    add_line("ክ/ከተማ ---------------------------------------------     ወረዳ ----------------------------------------")
    add_line("ስልክ -------------------------------------------------     ኢ-ሜይል -----------------------------------")
    add_line("ልዩ ቦታ ------------------------------------------------------------------------------------------------------------")
    add_line("የተሰማራበት የትራንስፖርት ዘርፍ", bold=True)
    
    # Checkbox Line for Transport Sectors
    p_box = doc.add_paragraph()
    p_box.paragraph_format.space_before = Pt(0)
    p_box.paragraph_format.space_after = Pt(2.5)
    p_box.paragraph_format.line_spacing = 1.25
    sectors = [
        ("ደረቅ ጭነት", "       "),
        ("አገር አቋ.የሕ.", "       "),
        ("ፈሳሽ", "       "),
        ("ታክሲ", "       "),
        ("ማንሻና መጎተቻ", "")
    ]
    for s_name, trailing in sectors:
        r_box = p_box.add_run("☐ ")
        r_box.font.name = "Segoe UI Symbol"
        r_box.font.size = Pt(10)
        r_box.font.bold = True
        r_box.font.color.rgb = RGBColor(0, 21, 138)
        
        r_txt = p_box.add_run(s_name + trailing)
        r_txt.font.name = "Nyala"
        r_txt.font.size = Pt(9.5)

    p_other = doc.add_paragraph()
    p_other.paragraph_format.space_before = Pt(0)
    p_other.paragraph_format.space_after = Pt(3)
    p_other.paragraph_format.line_spacing = 1.2
    r_obox = p_other.add_run("☐ ")
    r_obox.font.name = "Segoe UI Symbol"
    r_obox.font.size = Pt(10)
    r_obox.font.bold = True
    r_obox.font.color.rgb = RGBColor(0, 21, 138)
    r_otxt = p_other.add_run("ሌላ ----------------------------------------------------------------------------------------------------------------")
    r_otxt.font.name = "Nyala"
    r_otxt.font.size = Pt(9.5)

    add_line("የአባላቱ ብዛት ----------------------------         የተሸከርካሪ ብዛት ----------------------------")
    
    add_line("4. የድርጅቱ የዳይሬክተሮች ቦርድ አባላት ስም፣የሥራ ድርሻና ስልክ ቁጥር", bold=True)
    for i in range(1, 8):
        add_line(f"   4.{i}  ስም --------------------------------- የሥራ ድርሻ ------------------------- ስልክ ------------------------", space_after=2, font_size=9)

    add_line("5. የዋና ሥራ አስኪያጅ ስም -----------------------------------------------------------------------------", bold=True)
    add_line("            ስልክ ----------------------------------------    ተለዋጭ ----------------------------------------", space_after=2)
    add_line("            ኢ-ሜይል ---------------------------------------------------------------------------------------", space_after=3)

    add_line("የአክሲዮን ማኅበሩን/ድርጅቱ በፌዴሬሽኑ የሚወክል የሥራ ኃላፊ ስም ---------------------------------------", bold=True)
    add_line("            ስልክ ----------------------------------------    ተለዋጭ ----------------------------------------", space_after=2)
    add_line("            ኢ-ሜይል ---------------------------------------------------------------------------------------", space_after=3)

    add_line("የአክሲዮን ማኅበሩ/ትራንስፖርት ድርጅቱ ስም --------------------      ፊርማና -------------------------------------", space_after=3)
    add_line("ቀን ----------------------------------------", space_after=4)
    
    # Official Seal Box
    p_seal = doc.add_paragraph()
    p_seal.paragraph_format.space_before = Pt(0)
    p_seal.paragraph_format.space_after = Pt(0)
    p_seal.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    r_seal = p_seal.add_run("[   የድርጅቱ ይፋዊ ማኅተም / Official Corporate Seal   ]")
    r_seal.font.name = "Nyala"
    r_seal.font.size = Pt(8.5)
    r_seal.font.bold = True
    r_seal.font.color.rgb = RGBColor(0, 21, 138)

    targets = [
        "client/public/downloads/ቅጽ.docx",
        "client/public/downloads/ETEF_Membership_Registration_Form.docx",
        "client/public/downloads/qts.docx",
        "client/public/documents/ETEF_Membership_Form.docx",
        "client/public/ETEF_Registration_Form.docx",
        "client/public/form.docx"
    ]
    for target in targets:
        os.makedirs(os.path.dirname(target), exist_ok=True)
        doc.save(target)
        print(f"DOCX Saved: {target} ({os.path.getsize(target)} bytes)")

def generate_single_page_pdf():
    logo_path = os.path.abspath("client/public/images/etef_logo_round.png")
    with open(logo_path, "rb") as f:
        logo_b64 = base64.b64encode(f.read()).decode("utf-8")

    html_content = f"""<!DOCTYPE html>
<html lang="am">
<head>
<meta charset="utf-8">
<title>ETEF Membership Form</title>
<style>
  @page {{
    size: A4 portrait;
    margin: 10mm 14mm 10mm 14mm;
  }}
  * {{
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }}
  html, body {{
    font-family: 'Nyala', 'Noto Sans Ethiopic', 'Abyssinica SIL', 'Segoe UI', sans-serif;
    color: #0f172a;
    font-size: 9.6pt;
    line-height: 1.52;
    background: #fff;
    width: 100%;
    height: 276mm;
  }}
  .page-sheet {{
    width: 100%;
    min-height: 276mm;
    height: 276mm;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }}
  .page-main {{
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
  }}
  .header-table {{
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 6px;
  }}
  .header-table td {{
    vertical-align: middle;
  }}
  .logo-cell {{
    width: 64px;
  }}
  .logo-img {{
    width: 58px;
    height: 58px;
    object-fit: contain;
    display: block;
  }}
  .title-cell {{
    padding-left: 10px;
  }}
  .org-title-am {{
    font-size: 14pt;
    font-weight: 800;
    color: #00158a;
    line-height: 1.2;
  }}
  .org-title-en {{
    font-size: 8.8pt;
    font-weight: 700;
    color: #1e293b;
    letter-spacing: 0.3px;
    margin-top: 2px;
  }}
  .org-sub {{
    font-size: 7.8pt;
    color: #64748b;
    margin-top: 2px;
  }}
  .ref-cell {{
    text-align: right;
    font-size: 7.8pt;
    color: #64748b;
    font-weight: 600;
    white-space: nowrap;
    line-height: 1.45;
  }}
  .blue-divider {{
    border: none;
    border-top: 1.5px solid #00158a;
    margin: 6px 0 12px 0;
  }}
  .doc-title {{
    text-align: center;
    font-size: 13pt;
    font-weight: 800;
    color: #00158a;
    margin-bottom: 14px;
    letter-spacing: -0.2px;
  }}
  .content-section {{
    display: flex;
    flex-direction: column;
    gap: 10px;
  }}
  .line-row {{
    font-size: 9.4pt;
    color: #1e293b;
    white-space: normal;
    line-height: 1.55;
  }}
  .line-bold {{
    font-weight: 700;
    color: #00158a;
    margin-top: 8px;
    font-size: 9.8pt;
  }}
  .board-item {{
    padding-left: 12px;
    font-size: 9pt;
    line-height: 1.55;
  }}
  .indent-line {{
    padding-left: 24px;
    font-size: 9.1pt;
    line-height: 1.55;
  }}
  .bottom-table {{
    width: 100%;
    margin-top: 20px;
  }}
  .seal-box {{
    border: 1.5px dashed #00158a;
    background: #f8fafc;
    color: #00158a;
    font-size: 8.5pt;
    font-weight: 700;
    padding: 12px 22px;
    text-align: center;
    display: inline-block;
    border-radius: 4px;
  }}
  .chk-row {{
    display: flex;
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 6px 10px;
    width: 100%;
    margin: 3px 0;
  }}
  .chk-item {{
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 8.7pt;
    white-space: nowrap;
  }}
  .chk-box {{
    width: 12px;
    height: 12px;
    border: 1.4px solid #00158a;
    border-radius: 2px;
    display: inline-block;
    background: #fff;
    flex-shrink: 0;
  }}
  .page-footer {{
    margin-top: auto;
    padding-top: 4px;
    width: 100%;
    flex-shrink: 0;
  }}
  .footer-divider {{
    border: none;
    border-top: 1px solid #cbd5e1;
    margin: 0 0 5px 0;
  }}
  .footer-text {{
    text-align: center;
    font-size: 7.4pt;
    color: #64748b;
    line-height: 1.35;
  }}
</style>
</head>
<body>
<div class="page-sheet">
  <div class="page-main">
    <!-- HEADER -->
    <table class="header-table">
      <tr>
        <td class="logo-cell">
          <img src="data:image/png;base64,{logo_b64}" class="logo-img" alt="ETEF Logo" />
        </td>
        <td class="title-cell">
          <div class="org-title-am">የኢትዮጵያ ትራንስፖርት አሠሪዎች ፌዴሬሽን</div>
          <div class="org-title-en">ETHIOPIAN TRANSPORT EMPLOYERS' FEDERATION</div>
          <div class="org-sub">በኢፌዲሪ የሥራና ክህሎት ሚኒስቴር በአዋጅ ቁጥር 1156/2011 መሠረት የተመዘገበ ይፋዊ አሠሪዎች ፌዴሬሽን</div>
        </td>
        <td class="ref-cell">
          <div>Ref: ETEF/MEM/REG-001</div>
          <div>ቅጽ / Form 001</div>
        </td>
      </tr>
    </table>

    <hr class="blue-divider" />

    <!-- DOCUMENT TITLE -->
    <div class="doc-title">የትራንስፖርት ድርጅቶች የአባልነት መሙያ ቅጽ</div>

    <!-- EXACT CONTENT BODY -->
    <div class="content-section">
      <div class="line-row">የአክሲዮን ማኅበሩ/ትራንስፖርት ድርጅቱ ስም ---------------------------------------------------------------------------------</div>
      <div class="line-row">አድራሻ ክልል ----------------------------------------     ከተማ ----------------------------------------</div>
      <div class="line-row">ክ/ከተማ ---------------------------------------------     ወረዳ ----------------------------------------</div>
      <div class="line-row">ስልክ -------------------------------------------------     ኢ-ሜይል -----------------------------------</div>
      <div class="line-row">ልዩ ቦታ ------------------------------------------------------------------------------------------------------------</div>
      
      <div class="line-row line-bold">የተሰማራበት የትራንስፖርት ዘርፍ</div>
      <div class="chk-row">
        <span class="chk-item"><span class="chk-box"></span>ደረቅ ጭነት</span>
        <span class="chk-item"><span class="chk-box"></span>አገር አቋ.የሕ.</span>
        <span class="chk-item"><span class="chk-box"></span>ፈሳሽ</span>
        <span class="chk-item"><span class="chk-box"></span>ታክሲ</span>
        <span class="chk-item"><span class="chk-box"></span>ማንሻና መጎተቻ</span>
      </div>
      <div class="chk-row" style="margin-top: 1px;">
        <span class="chk-item" style="width: 100%;"><span class="chk-box"></span>ሌላ -------------------------------------------------------------------------------------------------------------</span>
      </div>
      <div class="line-row">የአባላቱ ብዛት ----------------------------         የተሸከርካሪ ብዛት ----------------------------</div>

      <div class="line-row line-bold">4.  የድርጅቱ የዳይሬክተሮች ቦርድ አባላት ስም፣የሥራ ድርሻና ስልክ ቁጥር</div>
      <div class="line-row board-item">4.1  ስም --------------------------------- የሥራ ድርሻ ------------------------- ስልክ ------------------------</div>
      <div class="line-row board-item">4.2  ስም --------------------------------- የሥራ ድርሻ ------------------------- ስልክ ------------------------</div>
      <div class="line-row board-item">4.3  ስም --------------------------------- የሥራ ድርሻ ------------------------- ስልክ ------------------------</div>
      <div class="line-row board-item">4.4  ስም --------------------------------- የሥራ ድርሻ ------------------------- ስልክ ------------------------</div>
      <div class="line-row board-item">4.5  ስም --------------------------------- የሥራ ድርሻ ------------------------- ስልክ ------------------------</div>
      <div class="line-row board-item">4.6  ስም --------------------------------- የሥራ ድርሻ ------------------------- ስልክ ------------------------</div>
      <div class="line-row board-item">4.7  ስም --------------------------------- የሥራ ድርሻ ------------------------- ስልክ ------------------------</div>

      <div class="line-row line-bold">5.  የዋና ሥራ አስኪያጅ ስም -----------------------------------------------------------------------------</div>
      <div class="line-row indent-line">ስልክ ----------------------------------------    ተለዋጭ ----------------------------------------</div>
      <div class="line-row indent-line">ኢ-ሜይል ---------------------------------------------------------------------------------------</div>

      <div class="line-row line-bold">የአክሲዮን ማኅበሩን/ድርጅቱ በፌዴሬሽኑ የሚወክል የሥራ ኃላፊ ስም ---------------------------------------</div>
      <div class="line-row indent-line">ስልክ ----------------------------------------    ተለዋጭ ----------------------------------------</div>
      <div class="line-row indent-line">ኢ-ሜይል ---------------------------------------------------------------------------------------</div>

      <div class="line-row">የአክሲዮን ማኅበሩ/ትራንስፖርት ድርጅቱ ስም --------------------      ፊርማ -------------------------------------</div>
      
      <table class="bottom-table">
        <tr>
          <td style="vertical-align: middle;">
            <div class="line-row">ቀን ----------------------------------------</div>
          </td>
          <td style="text-align: right; vertical-align: middle;">
            <div class="seal-box">የድርጅቱ ማኅተም / Official Stamp</div>
          </td>
        </tr>
      </table>
    </div>
  </div>

  <!-- FOOTER ANCHORED AT BOTTOM OF A4 PAGE -->
  <footer class="page-footer">
    <hr class="footer-divider" />
    <div class="footer-text">
      አድራሻ፡ ሻገር ሲቲ ሕንፃ 3ኛ ፎቅ ቢሮ ቁጥር 301፣ ቃሊቲ፣ አዲስ አበባ | ስልክ፡ +251 980 724 573 | ኢ-ሜይል፡ etef@etef.org.et | www.etef.org.et<br/>
      በኢፌዲሪ የሥራና ክህሎት ሚኒስቴር በአዋጅ ቁጥር 1156/2011 መሠረት የተመዘገበ ይፋዊ አሠሪዎች ፌዴሬሽን · Single A4 Page Registration Form
    </div>
  </footer>
</div>
</body>
</html>"""

    html_file = os.path.abspath("temp_form_page.html")
    with open(html_file, "w", encoding="utf-8") as f:
        f.write(html_content)

    edge_path = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
    user_data = os.path.abspath("temp_edge_user")

    pdf_targets = [
        os.path.abspath("client/public/ETEF-Membership-Form.pdf"),
        os.path.abspath("client/public/downloads/ETEF-Membership-Form.pdf"),
        os.path.abspath("client/public/public/ETEF-Membership-Form.pdf"),
        os.path.abspath("client/public/documents/ETEF_Membership_Registration_Form.pdf")
    ]

    primary_pdf = pdf_targets[0]
    if os.path.exists(primary_pdf):
        os.remove(primary_pdf)

    cmd = [
        edge_path,
        "--headless=new",
        "--disable-gpu",
        "--no-first-run",
        f"--user-data-dir={user_data}",
        "--no-pdf-header-footer",
        f"--print-to-pdf={primary_pdf}",
        f"file:///{html_file.replace(os.sep, '/')}"
    ]
    subprocess.run(cmd, check=True)
    print(f"Primary PDF Generated: {primary_pdf} ({os.path.getsize(primary_pdf)} bytes)")

    for copy_target in pdf_targets[1:]:
        os.makedirs(os.path.dirname(copy_target), exist_ok=True)
        shutil.copyfile(primary_pdf, copy_target)
        print(f"Copied PDF to: {copy_target}")

if __name__ == "__main__":
    generate_single_page_docx()
    generate_single_page_pdf()
