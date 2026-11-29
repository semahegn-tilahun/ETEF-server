import docx
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
import os

src_path = r"C:\Users\TEDDY COMPUTER\.gemini\antigravity\brain\75f48378-7f87-485f-8433-75df94331dc4\.user_uploaded\media_1795947197147_c28512d7.docx"
doc = docx.Document(src_path)

logo_path = os.path.abspath("client/public/images/etef_logo_round.png")

for section in doc.sections:
    section.top_margin = Inches(0.6)
    section.bottom_margin = Inches(0.6)
    section.left_margin = Inches(0.7)
    section.right_margin = Inches(0.7)
    
    # Professional Header
    header = section.header
    # Clear any existing paragraphs in header
    hp = header.paragraphs[0]
    hp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    hrun1 = hp.add_run("የኢትዮጵያ ትራንስፖርት አሠሪዎች ፌዴሬሽን (ETEF) | Ref: ETEF/MEM/REG-001")
    hrun1.font.name = "Nyala"
    hrun1.font.size = Pt(8.5)
    hrun1.font.color.rgb = RGBColor(100, 115, 130)
    
    # If header table is desired:
    # A small table in header with logo on left and official title on right
    htable = header.add_table(rows=1, cols=2, width=Inches(6.8))
    htable.alignment = WD_TABLE_ALIGNMENT.CENTER
    htable.rows[0].cells[0].width = Inches(0.9)
    htable.rows[0].cells[1].width = Inches(5.9)
    
    c_logo = htable.cell(0, 0)
    c_logo.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
    p_l = c_logo.paragraphs[0]
    p_l.alignment = WD_ALIGN_PARAGRAPH.LEFT
    if os.path.exists(logo_path):
        p_l.add_run().add_picture(logo_path, width=Inches(0.75))
        
    c_text = htable.cell(0, 1)
    c_text.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
    p_t = c_text.paragraphs[0]
    p_t.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    r_org = p_t.add_run("የኢትዮጵያ ትራንስፖርት አሠሪዎች ፌዴሬሽን\nETHIOPIAN TRANSPORT EMPLOYERS' FEDERATION")
    r_org.font.name = "Nyala"
    r_org.font.size = Pt(9.5)
    r_org.font.bold = True
    r_org.font.color.rgb = RGBColor(0, 21, 138)
    
    # Professional Footer
    footer = section.footer
    fp = footer.paragraphs[0]
    fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
    frun = fp.add_run("አድራሻ፡ ሻገር ሲቲ ሕንፃ 3ኛ ፎቅ ቢሮ ቁጥር 301፣ ቃሊቲ፣ አዲስ አበባ | ስልክ፡ +251 980 724 573 | ኢ-ሜይል፡ etef@etef.org.et | www.etef.org.et\n"
                      "በኢፌዲሪ የሥራና ክህሎት ሚኒስቴር በአዋጅ ቁጥር 1156/2011 መሠረት የተመዘገበ ይፋዊ አሠሪዎች ፌዴሬሽን")
    frun.font.name = "Nyala"
    frun.font.size = Pt(8)
    frun.font.color.rgb = RGBColor(100, 115, 130)

targets = [
    "client/public/downloads/ቅጽ.docx",
    "client/public/downloads/ETEF_Membership_Registration_Form.docx",
    "client/public/form.docx"
]
for output_path in targets:
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    doc.save(output_path)
    print("Saved modified original docx to:", output_path, "Size:", os.path.getsize(output_path))
