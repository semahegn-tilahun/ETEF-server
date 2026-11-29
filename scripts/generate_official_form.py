import docx
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import qn, nsdecls
import os

def set_cell_shading(cell, color_hex):
    shading_xml = f'<w:shd {nsdecls("w")} w:fill="{color_hex}"/>'
    cell._tc.get_or_add_tcPr().append(parse_xml(shading_xml))

def set_cell_margins(cell, top=100, bottom=100, left=150, right=150):
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = OxmlElement('w:tcMar')
    for m, val in [('w:top', top), ('w:bottom', bottom), ('w:left', left), ('w:right', right)]:
        node = OxmlElement(m)
        node.set(qn('w:w'), str(val))
        node.set(qn('w:type'), 'dxa')
        tcMar.append(node)
    tcPr.append(tcMar)

def set_cell_border(cell, **kwargs):
    """
    kwargs: top, bottom, left, right
    values: dict(sz=12, val='single', color='00158a')
    """
    tcPr = cell._tc.get_or_add_tcPr()
    tcBorders = OxmlElement('w:tcBorders')
    for b_name in ['top', 'left', 'bottom', 'right']:
        if b_name in kwargs:
            edge = OxmlElement(f'w:{b_name}')
            for key, val in kwargs[b_name].items():
                edge.set(qn(f'w:{key}'), str(val))
            tcBorders.append(edge)
        else:
            edge = OxmlElement(f'w:{b_name}')
            edge.set(qn('w:val'), 'none')
            tcBorders.append(edge)
    tcPr.append(tcBorders)

def build_form_document():
    doc = docx.Document()
    
    # Page setup - A4 with 0.6 inch margins for a compact, professional 2-page form
    for section in doc.sections:
        section.top_margin = Inches(0.5)
        section.bottom_margin = Inches(0.5)
        section.left_margin = Inches(0.6)
        section.right_margin = Inches(0.6)
        section.page_width = Inches(8.27)
        section.page_height = Inches(11.69)
        
        # Professional Header
        header = section.header
        header_p = header.paragraphs[0]
        header_p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        h_run = header_p.add_run("የኢትዮጵያ ትራንስፖርት አሠሪዎች ፌዴሬሽን | ETEF Official Document: ETEF/MEM/REG-001")
        h_run.font.name = "Nyala"
        h_run.font.size = Pt(8.5)
        h_run.font.color.rgb = RGBColor(120, 130, 145)

        # Professional Footer
        footer = section.footer
        footer_p = footer.paragraphs[0]
        footer_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        f_run = footer_p.add_run("አድራሻ፡ ሻገር ሲቲ ሕንፃ 3ኛ ፎቅ ቢሮ ቁጥር 301፣ ቃሊቲ፣ አዲስ አበባ | ስልክ፡ +251 980 724 573 | ኢ-ሜይል፡ etef@etef.org.et | www.etef.org.et\n"
                                 "Shager City Building, 3rd Floor, Office 301, Akaki Kality, Addis Ababa, Ethiopia | Official Statutory Form under Proclamation No. 1156/2019")
        f_run.font.name = "Nyala"
        f_run.font.size = Pt(8)
        f_run.font.color.rgb = RGBColor(100, 115, 130)

    # 1. TOP HEADER TABLE: Logo (Left) + Bilingual Titles (Right)
    header_table = doc.add_table(rows=1, cols=2)
    header_table.alignment = WD_TABLE_ALIGNMENT.CENTER
    header_table.autofit = False
    
    col_widths = [Inches(1.1), Inches(6.0)]
    for row in header_table.rows:
        for idx, width in enumerate(col_widths):
            row.cells[idx].width = width

    # Left Cell: Logo
    cell_logo = header_table.cell(0, 0)
    cell_logo.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
    logo_p = cell_logo.paragraphs[0]
    logo_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    logo_path = os.path.abspath("client/public/images/etef_logo_round.png")
    if os.path.exists(logo_path):
        logo_p.add_run().add_picture(logo_path, width=Inches(0.95))

    # Right Cell: Title & Registration Authority
    cell_title = header_table.cell(0, 1)
    cell_title.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
    p_title = cell_title.paragraphs[0]
    p_title.paragraph_format.space_after = Pt(2)
    p_title.paragraph_format.line_spacing = 1.15
    
    r_am = p_title.add_run("የኢትዮጵያ ትራንስፖርት አሠሪዎች ፌዴሬሽን\n")
    r_am.font.name = "Nyala"
    r_am.font.size = Pt(14)
    r_am.font.bold = True
    r_am.font.color.rgb = RGBColor(0, 21, 138) # #00158a

    r_en = p_title.add_run("ETHIOPIAN TRANSPORT EMPLOYERS' FEDERATION (ETEF)\n")
    r_en.font.name = "Calibri"
    r_en.font.size = Pt(10)
    r_en.font.bold = True
    r_en.font.color.rgb = RGBColor(20, 45, 95)

    r_sub = p_title.add_run("በኢፌዲሪ የሥራና ክህሎት ሚኒስቴር በአዋጅ ቁጥር 1156/2011 መሠረት በሕግ የተመዘገበ ይፋዊ አሠሪዎች ፌዴሬሽን\n"
                           "Registered under Federal Labor Proclamation No. 1156/2019 · Reg Code: ETEF/FED/001")
    r_sub.font.name = "Nyala"
    r_sub.font.size = Pt(8.5)
    r_sub.font.color.rgb = RGBColor(80, 95, 115)

    # Decorative Blue Divider Line
    divider = doc.add_paragraph()
    divider.paragraph_format.space_before = Pt(4)
    divider.paragraph_format.space_after = Pt(6)
    d_run = divider.add_run("━" * 58)
    d_run.font.size = Pt(10)
    d_run.font.color.rgb = RGBColor(0, 21, 138)

    # 2. DOCUMENT TITLE BANNER
    title_p = doc.add_paragraph()
    title_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    title_p.paragraph_format.space_before = Pt(2)
    title_p.paragraph_format.space_after = Pt(10)
    
    t_am = title_p.add_run("የትራንስፖርት ድርጅቶች የአባልነት መሙያ ቅጽ\n")
    t_am.font.name = "Nyala"
    t_am.font.size = Pt(13)
    t_am.font.bold = True
    t_am.font.color.rgb = RGBColor(0, 21, 138)

    t_en = title_p.add_run("COMMERCIAL TRANSPORT SECTORS OFFICIAL MEMBERSHIP REGISTRATION FORM")
    t_en.font.name = "Calibri"
    t_en.font.size = Pt(9.5)
    t_en.font.bold = True
    t_en.font.color.rgb = RGBColor(90, 105, 125)

    def add_section_header(text_am, text_en=""):
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(8)
        p.paragraph_format.space_after = Pt(4)
        run = p.add_run(f"■ {text_am}")
        run.font.name = "Nyala"
        run.font.size = Pt(10.5)
        run.font.bold = True
        run.font.color.rgb = RGBColor(0, 21, 138)
        if text_en:
            run_en = p.add_run(f" ({text_en})")
            run_en.font.name = "Calibri"
            run_en.font.size = Pt(9)
            run_en.font.bold = True
            run_en.font.color.rgb = RGBColor(70, 85, 105)

    def add_field_line(text, space_after=4):
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(1)
        p.paragraph_format.space_after = Pt(space_after)
        p.paragraph_format.line_spacing = 1.25
        run = p.add_run(text)
        run.font.name = "Nyala"
        run.font.size = Pt(10)
        return p

    # SECTION 1: ORGANIZATION NAME
    add_section_header("1. የአክሲዮን ማኅበሩ / ትራንስፖርት ድርጅቱ መረጃ", "Organization Profile")
    add_field_line("የአክሲዮን ማኅበሩ / ትራንስፖርት ድርጅቱ ሙሉ ስም፡ ____________________________________________________________________")
    
    # SECTION 2: ADDRESS
    add_section_header("2. የድርጅቱ ይፋዊ አድራሻ", "Official Address")
    add_field_line("ክልል፡ _____________________________       ከተማ፡ _____________________________")
    add_field_line("ክፍለ ከተማ፡ _________________________       ወረዳ፡ _____________________________")
    add_field_line("ስልክ ቁጥር፡ _________________________       ኢ-ሜይል፡ ___________________________")
    add_field_line("ልዩ ቦታ (የቢሮ ሕንፃ / ቢሮ ቁጥር)፡ ____________________________________________________________________")

    # SECTION 3: TRANSPORT SECTOR
    add_section_header("3. የተሰማራበት የትራንስፖርት ዘርፍ", "Transport Sub-Sector & Fleet Statistics")
    
    # Sector Checkboxes styled cleanly
    p_box = doc.add_paragraph()
    p_box.paragraph_format.space_before = Pt(2)
    p_box.paragraph_format.space_after = Pt(4)
    p_box.paragraph_format.line_spacing = 1.3
    boxes_text = (
        "[   ] ደረቅ ጭነት (Freight & Cargo)          [   ] አገር አቋራጭ የሕዝብ (Cross-Country Bus)\n"
        "[   ] ፈሳሽ ጭነት (Liquid Fuel & Tanker)      [   ] ታክሲና የከተማ (City Taxi / Transit)\n"
        "[   ] ማንሻና መጎተቻ (Crane & Recovery)       [   ] ሌላ (Other): _______________________________"
    )
    r_boxes = p_box.add_run(boxes_text)
    r_boxes.font.name = "Nyala"
    r_boxes.font.size = Pt(10)
    r_boxes.font.color.rgb = RGBColor(20, 30, 45)

    add_field_line("የአባላቱ ጠቅላላ ብዛት፡ ________________________          የተሽከርካሪ ጠቅላላ ብዛት፡ ________________________")

    # SECTION 4: BOARD OF DIRECTORS TABLE
    add_section_header("4. የድርጅቱ የዳይሬክተሮች ቦርድ አባላት ስም፣ የሥራ ድርሻና ስልክ ቁጥር", "Board of Directors Roster")
    
    board_table = doc.add_table(rows=8, cols=4)
    board_table.alignment = WD_TABLE_ALIGNMENT.CENTER
    board_table.autofit = False

    t_widths = [Inches(0.6), Inches(2.7), Inches(2.0), Inches(1.8)]
    for row in board_table.rows:
        for idx, w in enumerate(t_widths):
            row.cells[idx].width = w

    headers = ["ተ.ቁ", "የዳይሬክተሮች ቦርድ አባል ሙሉ ስም", "የሥራ ድርሻ", "ስልክ ቁጥር"]
    for idx, text in enumerate(headers):
        cell = board_table.cell(0, idx)
        set_cell_shading(cell, "00158A")
        set_cell_margins(cell, top=80, bottom=80, left=100, right=100)
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        run = p.add_run(text)
        run.font.name = "Nyala"
        run.font.size = Pt(9.5)
        run.font.bold = True
        run.font.color.rgb = RGBColor(255, 255, 255)

    # 4.1 to 4.7
    for i in range(1, 8):
        row = board_table.rows[i]
        num_str = f"4.{i}"
        
        # Zebra shading
        bg_color = "F4F7FC" if i % 2 == 1 else "FFFFFF"
        for idx in range(4):
            cell = row.cells[idx]
            set_cell_shading(cell, bg_color)
            set_cell_margins(cell, top=60, bottom=60, left=100, right=100)
            set_cell_border(cell, 
                            top={'sz': 4, 'val': 'single', 'color': 'D0D7DE'},
                            bottom={'sz': 4, 'val': 'single', 'color': 'D0D7DE'},
                            left={'sz': 4, 'val': 'single', 'color': 'D0D7DE'},
                            right={'sz': 4, 'val': 'single', 'color': 'D0D7DE'})
        
        # No.
        p0 = row.cells[0].paragraphs[0]
        p0.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r0 = p0.add_run(num_str)
        r0.font.name = "Nyala"
        r0.font.size = Pt(9.5)
        r0.font.bold = True

    # SECTION 5: EXECUTIVE MANAGEMENT
    add_section_header("5. የዋና ሥራ አስኪያጅ መረጃ", "General Manager Details")
    add_field_line("የዋና ሥራ አስኪያጅ ሙሉ ስም፡ ____________________________________________________________________")
    add_field_line("ስልክ ቁጥር፡ _______________________   ተለዋጭ ስልክ፡ _______________________   ኢ-ሜይል፡ _______________________")

    # SECTION 6: AUTHORIZED REPRESENTATIVE
    add_section_header("6. የአክሲዮን ማኅበሩን / ድርጅቱን በፌዴሬሽኑ የሚወክል የሥራ ኃላፊ መረጃ", "Authorized Representative to ETEF")
    add_field_line("የተወካዩ ሙሉ ስም፡ ____________________________________________________________________")
    add_field_line("ስልክ ቁጥር፡ _______________________   ተለዋጭ ስልክ፡ _______________________   ኢ-ሜይል፡ _______________________")

    # SECTION 7: DECLARATION, SIGNATURE & OFFICIAL SEAL
    add_section_header("7. ማረጋገጫና ይፋዊ ማኅተም", "Declaration, Signature & Official Seal")
    
    decl_p = doc.add_paragraph()
    decl_p.paragraph_format.space_before = Pt(2)
    decl_p.paragraph_format.space_after = Pt(6)
    decl_run = decl_p.add_run("እኛ ከላይ ስማችንና አድራሻችን የተገለጸው ትራንስፖርት ድርጅት / አክሲዮን ማኅበር፣ በኢትዮጵያ ትራንስፖርት አሠሪዎች ፌዴሬሽን መተዳደሪያ ደንብና "
                            "በአዋጅ ቁጥር 1156/2011 ድንጋጌዎች መሠረት የፌዴሬሽኑ አባል ለመሆን ይህንን ማመልከቻ በይፋ እያቀረብን የተሰጡት መረጃዎች በሙሉ ትክክለኛ መሆናቸውን በፊርማችንና "
                            "በድርጅታችን ይፋዊ ማኅተም እናረጋግጣለን።")
    decl_run.font.name = "Nyala"
    decl_run.font.size = Pt(8.5)
    decl_run.font.color.rgb = RGBColor(60, 75, 90)

    # Signature Table
    sig_table = doc.add_table(rows=1, cols=2)
    sig_table.alignment = WD_TABLE_ALIGNMENT.CENTER
    sig_table.autofit = False
    sig_table.rows[0].cells[0].width = Inches(4.3)
    sig_table.rows[0].cells[1].width = Inches(2.8)

    # Left Cell: Signatures
    cell_sig = sig_table.rows[0].cells[0]
    set_cell_margins(cell_sig, top=60, bottom=60, left=80, right=80)
    p_sig = cell_sig.paragraphs[0]
    p_sig.paragraph_format.line_spacing = 1.3
    r_s = p_sig.add_run(
        "የአክሲዮን ማኅበሩ / ትራንስፖርት ድርጅቱ ስም፡ _____________________\n\n"
        "የሥራ ኃላፊው ፊርማ፡ _____________________________________\n\n"
        "ቀን (Date)፡ ________ / ________ / 20________ ዓ.ም."
    )
    r_s.font.name = "Nyala"
    r_s.font.size = Pt(9.5)

    # Right Cell: Official Stamp Box
    cell_seal = sig_table.rows[0].cells[1]
    set_cell_shading(cell_seal, "F8FAFC")
    set_cell_margins(cell_seal, top=100, bottom=100, left=80, right=80)
    set_cell_border(cell_seal,
                    top={'sz': 8, 'val': 'single', 'color': '00158A'},
                    bottom={'sz': 8, 'val': 'single', 'color': '00158A'},
                    left={'sz': 8, 'val': 'single', 'color': '00158A'},
                    right={'sz': 8, 'val': 'single', 'color': '00158A'})
    cell_seal.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
    p_seal = cell_seal.paragraphs[0]
    p_seal.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_seal.paragraph_format.space_before = Pt(14)
    p_seal.paragraph_format.space_after = Pt(14)
    r_seal = p_seal.add_run("የድርጅቱ ይፋዊ ማኅተም\n(Official Stamp / Seal)")
    r_seal.font.name = "Nyala"
    r_seal.font.size = Pt(9.5)
    r_seal.font.bold = True
    r_seal.font.color.rgb = RGBColor(0, 21, 138)

    # Save to targets
    targets = [
        "client/public/downloads/ቅጽ.docx",
        "client/public/downloads/ETEF_Membership_Registration_Form.docx",
        "client/public/form.docx"
    ]
    for t in targets:
        os.makedirs(os.path.dirname(t), exist_ok=True)
        doc.save(t)
        print(f"Saved: {t} ({os.path.getsize(t)} bytes)")

if __name__ == "__main__":
    build_form_document()
