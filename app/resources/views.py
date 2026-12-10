from urllib.parse import urlparse
from . import resources as resources_blueprint
from flask import render_template, request, redirect, url_for, jsonify, make_response
from flask_login import current_user
from . import sql_queries as db
from app.users.loginManager import role_required
from app.users.roles import MANAGER_ROLES, is_manager


CATEGORY_METADATA = {
    "college": {
        "display_name": "College",
        "image": "images/college.jpg",
        "icon": "fa-graduation-cap",
        "description": "Explore resources for college planning, applications, admissions, campus visits, and higher education opportunities.",
    },
    "scholarships": {
        "display_name": "Scholarships",
        "image": "images/scholarships.jpg",
        "icon": "fa-award",
        "description": "Find scholarships, financial aid programs, local grants, and other funding opportunities to help pay for education.",
    },
    "scholarship": {
        "display_name": "Scholarships",
        "image": "images/scholarships.jpg",
        "icon": "fa-award",
        "description": "Find scholarships, financial aid programs, local grants, and other funding opportunities to help pay for education.",
    },
    "mental": {
        "display_name": "Mental Health",
        "image": "images/mentalhealth.jpg",
        "icon": "fa-heart-pulse",
        "description": "Access counseling services, wellness resources, crisis support, and tools that promote mental and emotional well-being.",
    },
    "mental health": {
        "display_name": "Mental Health",
        "image": "images/mentalhealth.jpg",
        "icon": "fa-heart-pulse",
        "description": "Access counseling services, wellness resources, crisis support, and tools that promote mental and emotional well-being.",
    },
    "jobs": {
        "display_name": "Jobs",
        "image": "images/jobs.jpg",
        "icon": "fa-briefcase",
        "description": "Discover job opportunities, internships, summer employment, career exploration programs, and resume and interview help.",
    },
    "job": {
        "display_name": "Jobs",
        "image": "images/jobs.jpg",
        "icon": "fa-briefcase",
        "description": "Discover job opportunities, internships, summer employment, career exploration programs, and resume and interview help.",
    },
    "activities": {
        "display_name": "Activities",
        "image": "images/activities.jpg",
        "icon": "fa-people-group",
        "description": "Get involved through clubs, sports, volunteer work, youth groups, events, and community programs that match your interests.",
    },
    "other": {
        "display_name": "Other",
        "image": "images/other.jpg",
        "icon": "fa-compass",
        "description": "Browse additional support services, community resources, workshops, and miscellaneous resources.",
    },
}


def _extract_domain(url):
    if not url:
        return ""
    parsed = urlparse(url if "://" in url else f"https://{url}")
    host = (parsed.netloc or parsed.path.split("/")[0]).strip().lower()
    if host.startswith("www."):
        host = host[4:]
    return host


def _enrich_resources(resources_list):
    enriched = []
    for res in resources_list or []:
        raw_cat = (res.get("resource_category_name") or "").strip()
        meta = CATEGORY_METADATA.get(raw_cat.lower(), {})
        item = dict(res)
        item["category_display_name"] = meta.get("display_name") or raw_cat.title()
        item["category_icon"] = meta.get("icon") or "fa-folder-open"
        item["display_domain"] = _extract_domain(res.get("url", ""))
        enriched.append(item)
    return enriched


def _enrich_categories(categories_list):
    enriched = []
    for cat in categories_list or []:
        raw_name = (cat.get("resource_category_name") or "").strip()
        key = raw_name.lower()
        meta = CATEGORY_METADATA.get(key, {})
        display_name = meta.get("display_name") or raw_name.title()
        image_path = meta.get("image") or "images/other.jpg"
        icon = meta.get("icon") or "fa-folder-open"
        description = meta.get("description") or f"Browse {display_name} resources and support opportunities."
        cat_id = cat["resource_category_id"]

        enriched.append({
            "resource_category_id": cat_id,
            "resource_category_name": raw_name,
            "display_name": display_name,
            "image_url": url_for("static", filename=image_path),
            "icon": icon,
            "description": description,
            "search_url": url_for("resources.search", category=cat_id),
            "resource_count": int(cat.get("resource_count") or 0),
        })
    return enriched


def _wants_json():
    return (
        request.headers.get("X-Requested-With") == "XMLHttpRequest"
        or "application/json" in request.headers.get("Accept", "")
        or request.is_json
    )


def _no_cache_json(payload, status=200):
    response = make_response(jsonify(payload), status)
    response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
    return response


@resources_blueprint.route("/resources")
@resources_blueprint.route("/resource-directory")
def resource_directory():
    """Display resource categories dynamically from the database."""
    categories_list = _enrich_categories(db.get_resource_categories())
    return render_template("resources/resourceDirectory.html", categories=categories_list)


@resources_blueprint.route("/resources/search")
def search():
    """Search and display resources dynamically from the database."""
    categories_list = _enrich_categories(db.get_resource_categories())

    category_id = request.args.get("category", default=0, type=int)
    if category_id < 0:
        category_id = 0

    valid_ids = {c["resource_category_id"] for c in categories_list}
    if category_id != 0 and category_id not in valid_ids:
        category_id = 0

    resources = _enrich_resources(db.get_resources(category_id))
    return render_template(
        "resources/resourcesearch.html",
        resources=resources,
        categories=categories_list,
        selected_category_id=category_id,
    )


@resources_blueprint.route("/admin/resources")
@role_required(MANAGER_ROLES)
def resources_admin():
    categories_list = _enrich_categories(db.get_resource_categories())
    resources = db.get_resources()
    tags_list = db.get_tags()

    return render_template(
        "resources/admin.html",
        resources=resources,
        categories=categories_list,
        tag_list=tags_list,
    )


@resources_blueprint.route("/api/resources", methods=["GET"])
def api_get_resources():
    """JSON endpoint for live-updating resource listings."""
    category_id = request.args.get("category", default=0, type=int)
    if category_id < 0:
        category_id = 0

    categories_list = _enrich_categories(db.get_resource_categories())
    valid_ids = {c["resource_category_id"] for c in categories_list}
    if category_id != 0 and category_id not in valid_ids:
        category_id = 0

    resources = _enrich_resources(db.get_resources(category_id))
    return _no_cache_json({
        "resources": resources,
        "categories": categories_list,
        "selected_category_id": category_id,
        "is_manager": is_manager(current_user),
    })


@resources_blueprint.route("/api/resources/categories", methods=["GET"])
def api_get_categories():
    """JSON endpoint for live-updating category cards and resource counts."""
    categories_list = _enrich_categories(db.get_resource_categories())
    return _no_cache_json({"categories": categories_list})


@resources_blueprint.route("/resources/upload", methods=["POST"])
@role_required(MANAGER_ROLES)
def upload_resource():
    data = {
        "title": request.form.get("title", "").strip(),
        "url": request.form.get("url", "").strip(),
        "resource_category_id": request.form.get("resource_category_id", "").strip(),
        "description": request.form.get("description", "").strip(),
        "contact_name": request.form.get("contact_name", "").strip(),
        "contact_email": request.form.get("contact_email", "").strip(),
        "contact_phone": request.form.get("contact_phone", "").strip(),
        "selected_tags": request.form.getlist("tags-list[]"),
        "user_id": current_user.id,
    }

    if not data["title"] or not data["url"] or not data["resource_category_id"]:
        if _wants_json():
            return _no_cache_json({"success": False, "error": "Title, URL, and Category are required."}, 400)
        return redirect(url_for("resources.resources_admin"))

    try:
        resource_id = db.add_resource(data)
        if _wants_json():
            return _no_cache_json({
                "success": True,
                "resource_id": resource_id,
                "resources": _enrich_resources(db.get_resources()),
                "categories": _enrich_categories(db.get_resource_categories()),
            }, 201)
        return redirect(url_for("resources.resources_admin"))
    except Exception as e:
        if _wants_json():
            return _no_cache_json({"success": False, "error": str(e)}, 500)
        return redirect(url_for("resources.resources_admin"))


@resources_blueprint.route("/resources/<int:resource_id>/edit", methods=["POST"])
@role_required(MANAGER_ROLES)
def edit_resource(resource_id: int):
    """Edit an existing resource."""
    title = request.form.get("title", "").strip()
    description = request.form.get("description", "").strip()
    url = request.form.get("url", "").strip()
    resource_category_id = request.form.get("resource_category_id", "").strip()
    contact_name = (request.form.get("contact_name") or request.form.get("name") or "").strip()
    contact_email = (request.form.get("contact_email") or request.form.get("email") or "").strip()
    contact_phone = (request.form.get("contact_phone") or request.form.get("phone") or "").strip()

    if not title or not url or not resource_category_id:
        if _wants_json():
            return _no_cache_json({"success": False, "error": "Title, URL, and Category are required."}, 400)
        return redirect(url_for("resources.resources_admin"))

    data = {
        "title": title,
        "description": description,
        "url": url,
        "resource_category_id": resource_category_id,
        "contact_name": contact_name,
        "contact_email": contact_email,
        "contact_phone": contact_phone,
    }

    try:
        existing = db.get_resource_by_id(resource_id)
        if not existing:
            if _wants_json():
                return _no_cache_json({"success": False, "error": "Resource not found."}, 404)
            return redirect(url_for("resources.resources_admin"))

        db.update_resource(resource_id, data)
        if _wants_json():
            category_id = request.args.get("category", default=0, type=int)
            return _no_cache_json({
                "success": True,
                "resource_id": resource_id,
                "resources": _enrich_resources(db.get_resources(category_id)),
                "categories": _enrich_categories(db.get_resource_categories()),
            })
        return redirect(url_for("resources.resources_admin"))
    except Exception as e:
        if _wants_json():
            return _no_cache_json({"success": False, "error": str(e)}, 500)
        return redirect(url_for("resources.resources_admin"))


@resources_blueprint.route("/resources/<int:resource_id>/delete", methods=["POST"])
@role_required(MANAGER_ROLES)
def delete_resource(resource_id: int):
    """Delete a resource by ID."""
    try:
        db.delete_resource(resource_id)
        if _wants_json():
            category_id = request.args.get("category", default=0, type=int)
            return _no_cache_json({
                "success": True,
                "resource_id": resource_id,
                "resources": _enrich_resources(db.get_resources(category_id)),
                "categories": _enrich_categories(db.get_resource_categories()),
            })
    except Exception as e:
        if _wants_json():
            return _no_cache_json({"success": False, "error": str(e)}, 500)
    return redirect(url_for("resources.resources_admin"))
