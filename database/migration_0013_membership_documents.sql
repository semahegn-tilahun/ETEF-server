-- database/migration_0013_modern_membership.sql

CREATE TABLE IF NOT EXISTS membership_applications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    application_number VARCHAR(50) NOT NULL UNIQUE,
    user_id INT NULL,
    
    -- 1. የድርጅትና የተወካይ መሠረታዊ መረጃ
    company_name_am VARCHAR(255) NOT NULL,
    company_name_en VARCHAR(255) NULL,
    representative_name VARCHAR(255) NOT NULL,
    representative_title VARCHAR(150) NULL,
    email VARCHAR(255) NOT NULL,
    phone VARCHAR(50) NOT NULL,
    
    -- 2. አድራሻና የትራንስፖርት ዘርፍ
    region VARCHAR(100) NOT NULL,
    city VARCHAR(100) NOT NULL,
    sub_city VARCHAR(100) NULL,
    woreda VARCHAR(50) NULL,
    house_number VARCHAR(50) NULL,
    po_box VARCHAR(50) NULL,
    transport_sector VARCHAR(150) NOT NULL, -- የጭነት፣ የሕዝብ፣ የፈሳሽ፣ ወዘተ.
    total_vehicles INT DEFAULT 1,
    total_employees INT DEFAULT 1,
    establishment_year VARCHAR(20) NULL,
    
    -- 3. የድርጅቱ የአመራር አባላትና ተጨማሪ ዝርዝር (JSON)
    board_members_json JSON NULL,
    application_details_json JSON NULL,
    
    -- 4. ዲጂታል ፊርማ፣ ማህተም እና A4 ሰነድ
    signature_data LONGTEXT NOT NULL, -- የዲጂታል ፊርማ ምስል (Data URL)
    stamp_image_path VARCHAR(500) NOT NULL, -- የድርጅቱ ማህተም ምስል
    generated_pdf_path VARCHAR(500) NULL,
    download_token VARCHAR(128) NULL UNIQUE,
    
    -- 5. የአድሚን ግምገማና ሁኔታ
    status ENUM('PENDING', 'REVIEW', 'APPROVED', 'REJECTED') DEFAULT 'PENDING',
    admin_notes TEXT NULL,
    reviewed_by INT NULL,
    reviewed_at DATETIME NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- ለፍለጋ ፍጥነት የሚረዱ ኢንዴክሶች
CREATE INDEX idx_membership_status ON membership_applications(status);
CREATE INDEX idx_membership_email ON membership_applications(email);
CREATE INDEX idx_membership_app_no ON membership_applications(application_number);