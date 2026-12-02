import json
from database import get_db_connection
import logging
from flask_mail import Message
from flask import render_template

from app import mail

#These functions will be called by the email service file to manage the 
#Once this functionality is complete, app/users/emailVerification will need to be changed to submit an email to the queue instead of immediately sending
#the next action after this function is creating the service itself, which will run separately from flask
#i.e python flasky.py THEN python email_service.py

#~~~~~~~~~~~~
#Email Queue Functions - Add things to the queue, retrieve emails from the queue, mark emails as being processed, then sent or failed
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
#Functions to actually process emails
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


#function that just does mail send
def send_email(msg):

    mail.send(msg)

#***
#These are the main things that the email service will be doing

#***
#Processes the email
def process_email(email):

    email_id = email["email_id"]

    # Make sure another worker has not already claimed it
    if not mark_email_processing(email_id):
        return False

    try:
        # Construct the email
        msg = build_email(email)

        # Send the email
        send_email(msg)

        # Update queue status
        mark_email_sent(email_id)

        return True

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