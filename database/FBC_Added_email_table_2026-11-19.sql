/*
Run this script in MySQL to create the email database table.
Database: flourish_bc
Backup Time: 2026-11-19 15:09:46
*/

DROP TABLE IF EXISTS `flourish_bc`.`email_queue`;

CREATE TABLE email_queue (
    email_id INT AUTO_INCREMENT PRIMARY KEY,

    recipient VARCHAR(255) NOT NULL,
    subject VARCHAR(255) NOT NULL,

    template_name VARCHAR(255) NOT NULL,
    template_data JSON,

    status ENUM(
        'pending',
        'processing',
        'sent',
        'failed'
    ) DEFAULT 'pending',

    attempts INT DEFAULT 0,
    last_error TEXT,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    sent_at TIMESTAMP NULL,

    INDEX idx_email_status (status, created_at)
);