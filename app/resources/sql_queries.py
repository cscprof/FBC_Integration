from database import db_class


def get_resource_categories():
    db = db_class()

    sql = """
        SELECT
            rc.resource_category_id,
            rc.resource_category_name,
            COUNT(r.resource_id) AS resource_count
        FROM resource_category rc
        LEFT JOIN resources r ON r.resource_category_id = rc.resource_category_id
        GROUP BY rc.resource_category_id, rc.resource_category_name
        ORDER BY rc.resource_category_id ASC
    """
    rows = db.query(sql)

    return rows


def get_tags():
    db = db_class()

    sql = """
        SELECT
            t.tag_id,
            t.tag_name
        FROM tags t
        ORDER BY t.tag_name ASC
    """

    rows = db.query(sql)

    return rows


def get_num_categories():
    db = db_class()

    sql = "SELECT COUNT(*) AS count FROM resource_category"
    rows = db.query(sql)

    return rows[0]['count'] if rows else 0


def get_tag_list():
    db = db_class()

    sql = "SELECT * FROM resource_tags"
    rows = db.query(sql)

    return rows


def get_resources(category_id=0):
    """Return resources with aggregated tags. Default category_id=0 returns all resources."""
    db = db_class()

    sql = """
        SELECT
            r.resource_id,
            r.title,
            r.description,
            r.url,
            r.resource_category_id,
            rc.resource_category_name,
            r.contact_name,
            r.contact_email,
            r.contact_phone,
            t.tag_id,
            t.tag_name
        FROM resources r
        INNER JOIN resource_category rc ON r.resource_category_id = rc.resource_category_id
        LEFT JOIN resource_tags rt ON r.resource_id = rt.resource_id
        LEFT JOIN tags t ON rt.tag_id = t.tag_id
    """

    params = None
    if category_id and int(category_id) != 0:
        sql += " WHERE r.resource_category_id = %s"
        params = (int(category_id),)

    sql += " ORDER BY r.resource_id DESC"

    rows = db.query(sql, params=params)

    # Deduplicate joined tag rows into one dict per resource
    grouped = {}
    ordered_ids = []

    for row in rows:
        rid = row['resource_id']
        if rid not in grouped:
            raw_title = (row.get('title') or '').strip()
            raw_desc = (row.get('description') or '').strip()
            # Legacy rows stored the resource name in `description` with `title` as NULL
            display_title = raw_title if raw_title else raw_desc
            details = raw_desc if raw_title else ''

            grouped[rid] = {
                'resource_id': rid,
                'title': display_title,
                'description': details,
                'url': (row.get('url') or '').strip(),
                'resource_category_id': row['resource_category_id'],
                'resource_category_name': row['resource_category_name'],
                'contact_name': (row.get('contact_name') or '').strip(),
                'contact_email': (row.get('contact_email') or '').strip(),
                'contact_phone': (row.get('contact_phone') or '').strip(),
                'tags': [],
                'tag_ids': [],
            }
            ordered_ids.append(rid)

        tag_name = row.get('tag_name')
        tag_id = row.get('tag_id')
        if tag_name and tag_name not in grouped[rid]['tags']:
            grouped[rid]['tags'].append(tag_name)
        if tag_id is not None and tag_id not in grouped[rid]['tag_ids']:
            grouped[rid]['tag_ids'].append(tag_id)

    result = []
    for rid in ordered_ids:
        item = grouped[rid]
        item['tags_csv'] = ', '.join(item['tags'])
        result.append(item)

    return result


def get_resource_by_id(resource_id):
    db = db_class()

    sql = """
        SELECT
            r.resource_id,
            r.title,
            r.description,
            r.url,
            r.resource_category_id,
            rc.resource_category_name,
            r.contact_name,
            r.contact_email,
            r.contact_phone
        FROM resources r
        INNER JOIN resource_category rc ON r.resource_category_id = rc.resource_category_id
        WHERE r.resource_id = %s
    """
    return db.query(sql, one_record=True, params=(int(resource_id),))


def add_resource(data):
    """Add a new resource using parameterized queries."""
    db = db_class()

    sql = """
        INSERT INTO resources (
            title,
            description,
            url,
            contact_name,
            contact_email,
            contact_phone,
            user_id,
            resource_category_id
        ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
    """

    params = (
        data.get('title') or None,
        data.get('description') or None,
        data.get('url') or None,
        data.get('contact_name') or None,
        data.get('contact_email') or None,
        data.get('contact_phone') or None,
        int(data['user_id']),
        int(data['resource_category_id']),
    )

    resource_id = db.insert(sql, params)

    add_tags(data.get('selected_tags', []), resource_id)

    return resource_id


def update_resource(resource_id, data):
    """Update an existing resource using parameterized queries."""
    db = db_class()

    sql = """
        UPDATE resources
        SET
            title = %s,
            description = %s,
            url = %s,
            contact_name = %s,
            contact_email = %s,
            contact_phone = %s,
            resource_category_id = %s
        WHERE resource_id = %s
    """

    params = (
        data.get('title') or None,
        data.get('description') or None,
        data.get('url') or None,
        data.get('contact_name') or None,
        data.get('contact_email') or None,
        data.get('contact_phone') or None,
        int(data['resource_category_id']),
        int(resource_id),
    )

    rowcount = db.execute(sql, params)

    if data.get('selected_tags') is not None:
        db.execute("DELETE FROM resource_tags WHERE resource_id = %s", (int(resource_id),))
        add_tags(data['selected_tags'], int(resource_id))

    return rowcount


def delete_resource(resource_id):
    """Delete a resource and its dependent tag/saved references."""
    db = db_class()
    rid = int(resource_id)

    db.execute("DELETE FROM resource_tags WHERE resource_id = %s", (rid,))
    db.execute("DELETE FROM saved_resources WHERE resource_id = %s", (rid,))
    return db.execute("DELETE FROM resources WHERE resource_id = %s", (rid,))


def add_tags(tag_list, resource_id):
    """Attach tags to a resource."""
    db = db_class()

    if tag_list:
        for tag in tag_list:
            try:
                r_id = int(resource_id)
                t_id = int(tag)
            except (ValueError, TypeError):
                continue
            sql = "INSERT INTO resource_tags (resource_id, tag_id) VALUES (%s, %s)"
            db.insert(sql, (r_id, t_id))
