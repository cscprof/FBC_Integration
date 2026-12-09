#Notes for future email implementation

#It might be better to have a separate email folder, but I didn't want to alter the file structure of the project just yet

#This file contains functions that will be called by a separate email_service file that will actually perform the tasks of the email service.
#Any mail that needs to be sent by the app will be sent to the database as pending, the email service will search for pending emails and try to send them

#Once that is functional, app/users/emailVerification will need to be changed to submit emails to the queue instead of automatically sending.

#The next step is completing the email_service itself, which will run independently from flask
#i.e, python flasky.py, python email_service.py

#It is possible these functions will not work as intended in tandem with the email_service when created
#As that becomes clearer, these functions will likely need to be altered, but the general idea of what they need to do is what I wanted to accomplish.

import json
from database import get_db_connection
import logging
from flask_mail import Message
from flask import render_template
from app import mail

#~~~~~~~~~~~~
#Email QUEUE FUNCTIONS - Add things to the queue, retrieve emails from the queue, mark emails as being processed, then sent or failed
#~~~~~~~~~~~~

#Add email to queue
def queue_email(recipient, subject, template_name, template_data=None):

    conn = get_db_connection()

    try:
        with conn.cursor() as cursor:
            sql = """
                INSERT INTO email_queue
                (recipient, subject, template_name, template_data)
                VALUES (%s, %s, %s, %s)
            """

            cursor.execute(sql, (
                recipient,
                subject,
                template_name,
                json.dumps(template_data or {})
            ))

            email_id = cursor.lastrowid

        conn.commit()
        return email_id

    except Exception:
        conn.rollback()
        raise

    finally:
        conn.close()


#Get email from database
def get_pending_emails(limit=10):

    conn = get_db_connection()

    try:
        with conn.cursor() as cursor:
            sql = """
                SELECT *
                FROM email_queue
                WHERE status = 'pending'
                ORDER BY created_at ASC
                LIMIT %s
            """

            cursor.execute(sql, (limit,))
            emails = cursor.fetchall()

        return emails

    finally:
        conn.close()


#Mark email as processeing
def mark_email_processing(email_id):

    conn = get_db_connection()

    try:
        with conn.cursor() as cursor:
            sql = """
                UPDATE email_queue
                SET status = 'processing'
                WHERE email_id = %s
                AND status = 'pending'
            """

            cursor.execute(sql, (email_id,))
            updated = cursor.rowcount

        conn.commit()
        return updated == 1

    finally:
        conn.close()


#Mark email as sent
def mark_email_sent(email_id):

    conn = get_db_connection()

    try:
        with conn.cursor() as cursor:
            sql = """
                UPDATE email_queue
                SET status = 'sent',
                    sent_at = CURRENT_TIMESTAMP
                WHERE email_id = %s
            """

            cursor.execute(sql, (email_id,))

        conn.commit()

    finally:
        conn.close()


#Mark email as failed
def mark_email_failed(email_id, error, max_attempts=3):

    conn = get_db_connection()

    try:
        with conn.cursor() as cursor:
            sql = """
                UPDATE email_queue
                SET status = CASE
                    WHEN attempts + 1 >= %s THEN 'failed'
                    ELSE 'pending'
                END,
                attempts = attempts + 1,
                last_error = %s
                WHERE email_id = %s
            """

            cursor.execute(sql, (
                max_attempts,
                str(error)[:2000],
                email_id
            ))

        conn.commit()

    finally:
        conn.close()

#~~~~~~~~~~~~~~~~~
#EMAIL SERVICE FUNCTIONS - Builds emails, send the email, processes the email, processes all the pending emails
#~~~~~~~~~~~~~~~~~

#Builds the email
def build_email(email):

    template_data = email["template_data"]

    if isinstance(template_data, str):
        template_data = json.loads(template_data)

    if template_data is None:
        template_data = {}

    html = render_template(
        email["template_name"],
        **template_data
    )

    msg = Message(
        subject=email["subject"],
        recipients=[email["recipient"]],
        html=html
    )

    return msg

#function that just does mail send, probably pointless but will look cleaner
def send_email(msg):

    mail.send(msg)

#These next 2 are main things that the email service will be doing

#***
#Processes the email
def process_email(email):

    email_id = email["email_id"]

    #Make sure it isnt currently being worked on
    if not mark_email_processing(email_id):
        return False

    try:
        #Buiild it
        msg = build_email(email)

        #Send it
        send_email(msg)

        #Reflect changes in queue
        mark_email_sent(email_id)

        return True

    #if it doesn't work, mark it as failed
    except Exception as error:

        logging.exception(
            "Failed to process email ID %s",
            email_id
        )

        mark_email_failed(email_id, error)

        return False

#***
#Processes all currently pending emails
def process_pending_emails(batch_size=10):

    emails = get_pending_emails(batch_size)

    successful = 0
    failed = 0

    for email in emails:

        if process_email(email):
            successful += 1
        else:
            failed += 1

    return {
        "processed": len(emails),
        "successful": successful,
        "failed": failed
    }