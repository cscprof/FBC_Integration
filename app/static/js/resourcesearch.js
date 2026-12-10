const POLL_INTERVAL_MS = 5000;
let lastResourcesSignature = "";

function formatCategoryLabel(name) {
    if (!name) return "Resource";
    return name.charAt(0).toUpperCase() + name.slice(1);
}

function getSelectedCategoryId() {
    const categorySelect = document.getElementById("resourceCategorySelect") || document.querySelector(".categoryselect");
    return categorySelect ? categorySelect.value : "0";
}

function extractDomain(url) {
    if (!url) return "";
    try {
        const parsed = new URL(url.includes("://") ? url : `https://${url}`);
        return parsed.hostname.replace(/^www\./i, "");
    } catch (e) {
        return url;
    }
}

function updateNoResultsState(visibleCount) {
    const noResultsEl = document.getElementById("noResultsState");
    const subtitleEl = document.getElementById("noResultsSubtitle");
    const resetBtn = document.getElementById("resetResourceFiltersBtn");
    if (!noResultsEl) return;

    if (visibleCount === 0) {
        const searchInput = document.querySelector(".searchinput");
        const searchValue = (searchInput ? searchInput.value : "").trim();
        const selectedCategory = getSelectedCategoryId();
        const hasFilters = Boolean(searchValue) || selectedCategory !== "0";

        if (subtitleEl) {
            if (searchValue) {
                subtitleEl.textContent = `No resources matched "${searchValue}". Try a different keyword or reset your filters.`;
            } else if (selectedCategory !== "0") {
                subtitleEl.textContent = "There are no resources in this category yet. Try browsing all categories.";
            } else {
                subtitleEl.textContent = "No resources are available right now.";
            }
        }
        if (resetBtn) {
            resetBtn.style.display = hasFilters ? "inline-flex" : "none";
        }
        noResultsEl.style.display = "flex";
    } else {
        noResultsEl.style.display = "none";
    }
}

function filterResources() {
    const searchInput = document.querySelector(".searchinput");
    const searchValue = (searchInput ? searchInput.value : "").trim().toLowerCase();
    const resourceBoxes = document.querySelectorAll("#resourcesgrid .resource-card-wrapper");

    let visibleCount = 0;

    resourceBoxes.forEach((box) => {
        const searchable = [
            box.getAttribute("data-title") || "",
            box.getAttribute("data-description") || "",
            box.getAttribute("data-category-name") || "",
            box.getAttribute("data-name") || "",
            box.getAttribute("data-email") || "",
            box.getAttribute("data-phone") || "",
            box.getAttribute("data-tags") || "",
        ].join(" ").toLowerCase();

        const matches = !searchValue || searchable.includes(searchValue);
        box.style.display = matches ? "" : "none";
        if (matches) visibleCount += 1;
    });

    updateNoResultsState(visibleCount);
}

function syncCategorySelect(categories) {
    if (!categories) return;

    const categorySelect = document.getElementById("resourceCategorySelect") || document.querySelector(".categoryselect");
    if (!categorySelect) return;

    const currentVal = categorySelect.value;
    categorySelect.innerHTML = "";

    const allOpt = document.createElement("option");
    allOpt.value = "0";
    allOpt.textContent = "All Categories";
    categorySelect.appendChild(allOpt);

    categories.forEach((cat) => {
        const opt = document.createElement("option");
        opt.value = String(cat.resource_category_id);
        opt.textContent = cat.display_name || formatCategoryLabel(cat.resource_category_name);
        categorySelect.appendChild(opt);
    });

    const hasCurrent = Array.from(categorySelect.options).some((o) => o.value === currentVal);
    categorySelect.value = hasCurrent ? currentVal : "0";
}

function renderResources(resources) {
    const grid = document.getElementById("resourcesgrid");
    if (!grid) return;

    grid.innerHTML = "";

    if (!resources || resources.length === 0) {
        updateNoResultsState(0);
        return;
    }

    resources.forEach((resource) => {
        const wrapper = document.createElement("div");
        wrapper.className = "resource-card-wrapper";
        wrapper.setAttribute("data-resource-id", String(resource.resource_id));
        wrapper.setAttribute("data-category", resource.resource_category_name || "");
        wrapper.setAttribute("data-category-id", String(resource.resource_category_id));
        wrapper.setAttribute("data-title", resource.title || "");
        wrapper.setAttribute("data-description", resource.description || "");
        wrapper.setAttribute("data-url", resource.url || "");
        wrapper.setAttribute("data-category-name", resource.resource_category_name || "");
        wrapper.setAttribute("data-name", resource.contact_name || "");
        wrapper.setAttribute("data-email", resource.contact_email || "");
        wrapper.setAttribute("data-phone", resource.contact_phone || "");
        wrapper.setAttribute("data-tags", resource.tags_csv || "");

        let cardLink;
        if (resource.url) {
            cardLink = document.createElement("a");
            cardLink.href = resource.url;
            cardLink.target = "_blank";
            cardLink.rel = "noopener noreferrer";
        } else {
            cardLink = document.createElement("div");
        }
        cardLink.className = "resource-card-link";

        const article = document.createElement("article");
        article.className = "resource-card";

        // Body with title and optional description
        const body = document.createElement("div");
        body.className = "resource-card-body";

        const titleEl = document.createElement("h3");
        titleEl.className = "resource-card-title";
        titleEl.textContent = resource.title || "";
        body.appendChild(titleEl);

        if (resource.description) {
            const descEl = document.createElement("p");
            descEl.className = "resource-card-desc";
            descEl.textContent = resource.description;
            body.appendChild(descEl);
        }

        // Footer with domain + external link icon
        const footer = document.createElement("div");
        footer.className = "resource-card-footer";

        const domainSpan = document.createElement("span");
        if (resource.url) {
            domainSpan.className = "resource-card-domain";
            domainSpan.textContent = resource.display_domain || extractDomain(resource.url);
            footer.appendChild(domainSpan);

            const extIcon = document.createElement("i");
            extIcon.className = "fa-solid fa-arrow-up-right-from-square resource-external-icon";
            extIcon.setAttribute("aria-hidden", "true");
            footer.appendChild(extIcon);
        } else {
            domainSpan.className = "resource-card-domain resource-no-link";
            domainSpan.textContent = "No website link";
            footer.appendChild(domainSpan);
        }

        article.appendChild(body);
        article.appendChild(footer);
        cardLink.appendChild(article);
        wrapper.appendChild(cardLink);
        grid.appendChild(wrapper);
    });

    filterResources();
}

async function fetchAndUpdateResources(force = false) {
    const grid = document.getElementById("resourcesgrid");
    if (!grid) return;

    const apiBase = grid.getAttribute("data-api-url") || "/api/resources";
    const categoryId = getSelectedCategoryId();
    const url = `${apiBase}?category=${encodeURIComponent(categoryId)}`;

    try {
        const response = await fetch(url, {
            headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" },
            cache: "no-store",
        });
        if (!response.ok) return;
        const data = await response.json();

        const signature = JSON.stringify({
            categoryId,
            resources: data.resources || [],
            categories: (data.categories || []).map((c) => [c.resource_category_id, c.display_name]),
        });

        if (force || signature !== lastResourcesSignature) {
            lastResourcesSignature = signature;
            syncCategorySelect(data.categories || []);
            renderResources(data.resources || []);
        }
    } catch (err) {
        // Silently retry on next poll interval
    }
}

document.addEventListener("DOMContentLoaded", () => {
    const searchInput = document.querySelector(".searchinput");
    const categorySelect = document.getElementById("resourceCategorySelect") || document.querySelector(".categoryselect");
    const grid = document.getElementById("resourcesgrid");
    const resetBtn = document.getElementById("resetResourceFiltersBtn");

    const urlParams = new URLSearchParams(window.location.search);
    const categoryParam = urlParams.get("category");
    if (categoryParam && categorySelect) {
        categorySelect.value = categoryParam;
    }

    if (searchInput) {
        searchInput.addEventListener("input", filterResources);
    }

    if (categorySelect) {
        categorySelect.addEventListener("change", (event) => {
            const newCategory = event.target.value;
            const searchBase = (grid && grid.getAttribute("data-search-base-url")) || "/resources/search";
            const nextUrl = `${searchBase}?category=${encodeURIComponent(newCategory)}`;
            if (window.history && window.history.replaceState) {
                window.history.replaceState(null, "", nextUrl);
            }
            fetchAndUpdateResources(true);
        });
    }

    if (resetBtn) {
        resetBtn.addEventListener("click", () => {
            if (searchInput) searchInput.value = "";
            if (categorySelect && categorySelect.value !== "0") {
                categorySelect.value = "0";
                const searchBase = (grid && grid.getAttribute("data-search-base-url")) || "/resources/search";
                if (window.history && window.history.replaceState) {
                    window.history.replaceState(null, "", `${searchBase}?category=0`);
                }
                fetchAndUpdateResources(true);
            } else {
                filterResources();
            }
        });
    }

    filterResources();
    fetchAndUpdateResources();
    setInterval(() => {
        if (!document.hidden) {
            fetchAndUpdateResources();
        }
    }, POLL_INTERVAL_MS);

    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) {
            fetchAndUpdateResources();
        }
    });
});
