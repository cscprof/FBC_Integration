const ADMIN_POLL_INTERVAL_MS = 5000;
let lastAdminSignature = "";

function openUploadModal() {
    const modal = document.getElementById("uploadModal");
    if (modal) modal.style.display = "flex";
}

function closeUploadModal() {
    const modal = document.getElementById("uploadModal");
    if (modal) modal.style.display = "none";
}

function closeEditModal() {
    const modal = document.getElementById("editModal");
    if (modal) modal.style.display = "none";
}

function openEditModal(button) {
    document.getElementById("editResourceId").value = button.getAttribute("data-resource-id") || "";
    document.getElementById("editTitle").value = button.getAttribute("data-title") || "";
    const descInput = document.getElementById("editDescription");
    if (descInput) {
        descInput.value = button.getAttribute("data-description") || "";
    }
    document.getElementById("editUrl").value = button.getAttribute("data-url") || "";
    document.getElementById("editCategory").value = button.getAttribute("data-category-id") || "";
    document.getElementById("editName").value = button.getAttribute("data-name") || "";
    document.getElementById("editEmail").value = button.getAttribute("data-email") || "";
    document.getElementById("editPhone").value = button.getAttribute("data-phone") || "";
    document.getElementById("editModal").style.display = "flex";
}

function formatCategoryName(name) {
    if (!name) return "";
    return name.charAt(0).toUpperCase() + name.slice(1);
}

function filterAdminRows() {
    const searchInput = document.getElementById("adminSearchInput");
    const categorySelect = document.getElementById("adminCategorySelect");
    const searchValue = (searchInput ? searchInput.value : "").trim().toLowerCase();
    const selectedCategoryId = categorySelect ? categorySelect.value : "all";
    const rows = document.querySelectorAll("#adminResourceRows tr[data-resource-id]");

    rows.forEach((row) => {
        const rowCategoryId = String(row.getAttribute("data-category-id") || "");
        const rowSearchText = (row.getAttribute("data-search") || "").toLowerCase();
        const matchesSearch = !searchValue || rowSearchText.includes(searchValue);
        const matchesCategory = selectedCategoryId === "all" || rowCategoryId === selectedCategoryId;
        row.style.display = matchesSearch && matchesCategory ? "" : "none";
    });
}

function syncAdminCategorySelects(categories) {
    if (!categories) return;

    const filterSelect = document.getElementById("adminCategorySelect");
    if (filterSelect) {
        const prev = filterSelect.value;
        filterSelect.innerHTML = "";
        const allOpt = document.createElement("option");
        allOpt.value = "all";
        allOpt.textContent = "All Categories";
        filterSelect.appendChild(allOpt);

        categories.forEach((cat) => {
            const opt = document.createElement("option");
            opt.value = String(cat.resource_category_id);
            opt.textContent = cat.display_name || formatCategoryName(cat.resource_category_name);
            filterSelect.appendChild(opt);
        });

        const exists = Array.from(filterSelect.options).some((o) => o.value === prev);
        filterSelect.value = exists ? prev : "all";
    }

    ["uploadCategory", "editCategory"].forEach((selectId) => {
        const selectEl = document.getElementById(selectId);
        if (!selectEl) return;
        const prev = selectEl.value;
        selectEl.innerHTML = "";
        const placeholder = document.createElement("option");
        placeholder.value = "";
        placeholder.textContent = "Category *";
        selectEl.appendChild(placeholder);

        categories.forEach((cat) => {
            const opt = document.createElement("option");
            opt.value = String(cat.resource_category_id);
            opt.textContent = cat.display_name || formatCategoryName(cat.resource_category_name);
            selectEl.appendChild(opt);
        });

        selectEl.value = prev;
    });
}

function renderAdminRows(resources) {
    const tbody = document.getElementById("adminResourceRows");
    if (!tbody) return;

    tbody.innerHTML = "";

    if (!resources || resources.length === 0) {
        const emptyTr = document.createElement("tr");
        const emptyTd = document.createElement("td");
        emptyTd.colSpan = 4;
        emptyTd.className = "has-text-centered no-resources-cell";
        emptyTd.textContent = "No resources found.";
        emptyTr.appendChild(emptyTd);
        tbody.appendChild(emptyTr);
        return;
    }

    resources.forEach((resource) => {
        const tr = document.createElement("tr");
        tr.setAttribute("data-resource-id", String(resource.resource_id));
        tr.setAttribute("data-category-id", String(resource.resource_category_id));
        tr.setAttribute("data-category", resource.resource_category_name || "");
        tr.setAttribute(
            "data-search",
            [
                resource.title || "",
                resource.description || "",
                resource.url || "",
                resource.contact_name || "",
                resource.contact_email || "",
                resource.contact_phone || "",
                resource.tags_csv || "",
            ].join(" ")
        );

        // Title column
        const titleTd = document.createElement("td");
        if (resource.url) {
            const link = document.createElement("a");
            link.href = resource.url;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            link.className = "resourcelink";
            link.textContent = resource.title || "";
            titleTd.appendChild(link);
        } else {
            titleTd.textContent = resource.title || "";
        }
        if (resource.description) {
            const descDiv = document.createElement("div");
            descDiv.className = "admin-resource-description";
            descDiv.textContent = resource.description;
            titleTd.appendChild(descDiv);
        }

        // Category column
        const catTd = document.createElement("td");
        catTd.textContent = formatCategoryName(resource.resource_category_name);

        // Contact column
        const contactTd = document.createElement("td");
        const hasContact = Boolean(resource.contact_name || resource.contact_email || resource.contact_phone);
        if (hasContact) {
            if (resource.contact_name) {
                const d = document.createElement("div");
                d.textContent = resource.contact_name;
                contactTd.appendChild(d);
            }
            if (resource.contact_email) {
                const d = document.createElement("div");
                d.textContent = resource.contact_email;
                contactTd.appendChild(d);
            }
            if (resource.contact_phone) {
                const d = document.createElement("div");
                d.textContent = resource.contact_phone;
                contactTd.appendChild(d);
            }
        } else {
            const dash = document.createElement("span");
            dash.className = "no-contact-dash";
            dash.textContent = "-";
            contactTd.appendChild(dash);
        }

        // Actions column
        const actionsTd = document.createElement("td");
        actionsTd.className = "has-text-centered";

        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "button is-small edit-resource-btn-inline";
        editBtn.setAttribute("data-resource-id", String(resource.resource_id));
        editBtn.setAttribute("data-title", resource.title || "");
        editBtn.setAttribute("data-description", resource.description || "");
        editBtn.setAttribute("data-url", resource.url || "");
        editBtn.setAttribute("data-category-id", String(resource.resource_category_id));
        editBtn.setAttribute("data-name", resource.contact_name || "");
        editBtn.setAttribute("data-email", resource.contact_email || "");
        editBtn.setAttribute("data-phone", resource.contact_phone || "");

        const icon = document.createElement("i");
        icon.className = "ui-icon fa-solid fa-pen-to-square";
        icon.setAttribute("aria-hidden", "true");
        editBtn.appendChild(icon);
        editBtn.appendChild(document.createTextNode(" Edit"));
        actionsTd.appendChild(editBtn);

        tr.appendChild(titleTd);
        tr.appendChild(catTd);
        tr.appendChild(contactTd);
        tr.appendChild(actionsTd);
        tbody.appendChild(tr);
    });

    filterAdminRows();
}

function applyAdminData(resources, categories, force = false) {
    const signature = JSON.stringify({
        resources: resources || [],
        categories: (categories || []).map((c) => [c.resource_category_id, c.display_name]),
    });

    if (force || signature !== lastAdminSignature) {
        lastAdminSignature = signature;
        syncAdminCategorySelects(categories || []);
        renderAdminRows(resources || []);
    }
}

async function fetchAndUpdateAdminResources(force = false) {
    const tbody = document.getElementById("adminResourceRows");
    const apiUrl = (tbody && tbody.getAttribute("data-api-url")) || "/api/resources";

    try {
        const response = await fetch(apiUrl, {
            headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" },
            cache: "no-store",
        });
        if (!response.ok) return;
        const data = await response.json();
        applyAdminData(data.resources || [], data.categories || [], force);
    } catch (err) {
        // Silently retry on next poll interval
    }
}

async function deleteResource() {
    const resourceId = document.getElementById("editResourceId").value;
    if (!resourceId || !confirm("Are you sure you want to delete this resource?")) {
        return;
    }

    const editForm = document.getElementById("editForm");
    const deleteTemplate = (editForm && editForm.getAttribute("data-delete-url-template")) || "/resources/0/delete";
    const deleteUrl = deleteTemplate.replace("/0/", `/${resourceId}/`);

    try {
        const response = await fetch(deleteUrl, {
            method: "POST",
            headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" },
        });
        const data = await response.json();
        if (response.ok && data.success) {
            closeEditModal();
            applyAdminData(data.resources || [], data.categories || [], true);
        } else {
            alert(data.error || "Could not delete resource.");
        }
    } catch (err) {
        alert("Failed to delete resource. Please try again.");
    }
}

document.addEventListener("DOMContentLoaded", () => {
    const tbody = document.getElementById("adminResourceRows");
    if (tbody) {
        tbody.addEventListener("click", (e) => {
            const button = e.target.closest(".edit-resource-btn-inline");
            if (button) {
                openEditModal(button);
            }
        });
    }

    const uploadFormEl = document.getElementById("uploadForm");
    if (uploadFormEl) {
        uploadFormEl.addEventListener("submit", async function (e) {
            e.preventDefault();
            try {
                const response = await fetch(this.action, {
                    method: "POST",
                    body: new FormData(this),
                    headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" },
                });
                const data = await response.json();
                if (response.ok && data.success) {
                    this.reset();
                    closeUploadModal();
                    applyAdminData(data.resources || [], data.categories || [], true);
                } else {
                    alert(data.error || "Could not add resource.");
                }
            } catch (err) {
                alert("Failed to add resource. Please try again.");
            }
        });
    }

    const editFormEl = document.getElementById("editForm");
    if (editFormEl) {
        editFormEl.addEventListener("submit", async function (e) {
            e.preventDefault();
            const resourceId = document.getElementById("editResourceId").value;
            const editTemplate = this.getAttribute("data-edit-url-template") || "/resources/0/edit";
            const submitUrl = editTemplate.replace("/0/", `/${resourceId}/`);

            try {
                const response = await fetch(submitUrl, {
                    method: "POST",
                    body: new FormData(this),
                    headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" },
                });
                const data = await response.json();
                if (response.ok && data.success) {
                    closeEditModal();
                    applyAdminData(data.resources || [], data.categories || [], true);
                } else {
                    alert(data.error || "Could not update resource.");
                }
            } catch (err) {
                alert("Failed to update resource. Please try again.");
            }
        });
    }

    const searchInput = document.getElementById("adminSearchInput");
    const categorySelect = document.getElementById("adminCategorySelect");
    if (searchInput) {
        searchInput.addEventListener("input", filterAdminRows);
    }
    if (categorySelect) {
        categorySelect.addEventListener("change", filterAdminRows);
    }

    window.addEventListener("click", (event) => {
        const editModal = document.getElementById("editModal");
        const uploadModal = document.getElementById("uploadModal");
        if (event.target === editModal) {
            closeEditModal();
        }
        if (event.target === uploadModal) {
            closeUploadModal();
        }
    });

    fetchAndUpdateAdminResources();
    setInterval(() => {
        if (!document.hidden) {
            fetchAndUpdateAdminResources();
        }
    }, ADMIN_POLL_INTERVAL_MS);

    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) {
            fetchAndUpdateAdminResources();
        }
    });
});
