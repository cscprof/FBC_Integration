document.addEventListener("DOMContentLoaded", () => {
    const POLL_INTERVAL_MS = 5000;
    const searchInput = document.querySelector(".searchinput");
    const categorySelect = document.getElementById("directoryCategorySelect") || document.querySelector(".categoryselect");
    const grid = document.getElementById("resourcesgrid");
    const apiUrl = (grid && grid.getAttribute("data-categories-api-url")) || "/api/resources/categories";

    let lastSignature = "";

    function formatResourceCount(count) {
        const num = Number(count) || 0;
        return num === 1 ? "1 resource" : `${num} resources`;
    }

    function filterCategories() {
        const searchValue = (searchInput ? searchInput.value : "").trim().toLowerCase();
        const selectedCategoryId = categorySelect ? categorySelect.value : "all";
        const links = grid ? grid.querySelectorAll(".directory-category-link") : [];

        links.forEach((link) => {
            const catId = String(link.getAttribute("data-category-id") || "");
            const textContent = link.innerText.toLowerCase();

            const matchesSearch = !searchValue || textContent.includes(searchValue);
            const matchesCategory = selectedCategoryId === "all" || catId === selectedCategoryId;

            link.style.display = matchesSearch && matchesCategory ? "" : "none";
        });
    }

    function syncCategoryDropdown(categories) {
        if (!categorySelect) return;
        const previousValue = categorySelect.value;

        categorySelect.innerHTML = "";
        const allOpt = document.createElement("option");
        allOpt.value = "all";
        allOpt.textContent = "All Categories";
        categorySelect.appendChild(allOpt);

        categories.forEach((cat) => {
            const opt = document.createElement("option");
            opt.value = String(cat.resource_category_id);
            opt.textContent = cat.display_name || cat.resource_category_name;
            categorySelect.appendChild(opt);
        });

        const stillExists = Array.from(categorySelect.options).some((o) => o.value === previousValue);
        categorySelect.value = stillExists ? previousValue : "all";
    }

    function createCategoryCard(cat) {
        const link = document.createElement("a");
        link.href = cat.search_url || `/resources/search?category=${encodeURIComponent(cat.resource_category_id)}`;
        link.className = "resource-card-link directory-category-link";
        link.setAttribute("data-category-id", String(cat.resource_category_id));
        link.setAttribute("data-category", String(cat.resource_category_name || "").toLowerCase());

        const box = document.createElement("div");
        box.className = "exampleboxes";
        box.setAttribute("data-category", String(cat.resource_category_name || "").toLowerCase());

        const imageWrap = document.createElement("div");
        imageWrap.className = "card-image";
        const img = document.createElement("img");
        img.src = cat.image_url || "/static/images/other.jpg";
        img.alt = cat.display_name || cat.resource_category_name || "Category";
        img.width = 140;
        img.height = 220;
        img.decoding = "async";
        imageWrap.appendChild(img);

        const content = document.createElement("div");
        content.className = "card-content";

        const heading = document.createElement("h3");
        heading.textContent = cat.display_name || cat.resource_category_name;

        const desc = document.createElement("p");
        desc.textContent = cat.description || "";

        const countBadge = document.createElement("span");
        countBadge.className = "category-resource-count";
        countBadge.textContent = formatResourceCount(cat.resource_count);

        content.appendChild(heading);
        content.appendChild(desc);
        content.appendChild(countBadge);

        box.appendChild(imageWrap);
        box.appendChild(content);
        link.appendChild(box);
        return link;
    }

    function updateCategoryCardInPlace(link, cat) {
        const nextHref = cat.search_url || `/resources/search?category=${encodeURIComponent(cat.resource_category_id)}`;
        if (link.getAttribute("href") !== nextHref) {
            link.setAttribute("href", nextHref);
        }

        const catSlug = String(cat.resource_category_name || "").toLowerCase();
        link.setAttribute("data-category", catSlug);
        const box = link.querySelector(".exampleboxes");
        if (box) box.setAttribute("data-category", catSlug);

        const img = link.querySelector(".card-image img");
        const nextImgUrl = cat.image_url || "/static/images/other.jpg";
        if (img && img.getAttribute("src") !== nextImgUrl) {
            img.setAttribute("src", nextImgUrl);
            img.alt = cat.display_name || cat.resource_category_name || "Category";
        }

        const heading = link.querySelector(".card-content h3");
        const nextTitle = cat.display_name || cat.resource_category_name || "";
        if (heading && heading.textContent !== nextTitle) {
            heading.textContent = nextTitle;
        }

        const desc = link.querySelector(".card-content p");
        const nextDesc = cat.description || "";
        if (desc && desc.textContent !== nextDesc) {
            desc.textContent = nextDesc;
        }

        const countBadge = link.querySelector(".category-resource-count");
        const nextCount = formatResourceCount(cat.resource_count);
        if (countBadge && countBadge.textContent.trim() !== nextCount) {
            countBadge.textContent = nextCount;
        }
    }

    function reconcileCategories(categories) {
        if (!grid) return;

        if (!categories || categories.length === 0) {
            grid.innerHTML = "";
            const empty = document.createElement("div");
            empty.className = "empty-resources-message";
            empty.textContent = "No resource categories available yet.";
            grid.appendChild(empty);
            return;
        }

        // Remove empty-state placeholder if categories now exist
        const emptyEl = grid.querySelector(".empty-resources-message");
        if (emptyEl) emptyEl.remove();

        const existingById = new Map();
        grid.querySelectorAll(".directory-category-link").forEach((el) => {
            existingById.set(String(el.getAttribute("data-category-id") || ""), el);
        });

        const incomingIds = new Set(categories.map((c) => String(c.resource_category_id)));

        // Remove cards for categories that no longer exist
        existingById.forEach((el, id) => {
            if (!incomingIds.has(id)) {
                el.remove();
            }
        });

        // Update existing cards in place (preserving <img> elements) or append new ones
        categories.forEach((cat) => {
            const id = String(cat.resource_category_id);
            const existing = existingById.get(id);
            if (existing) {
                updateCategoryCardInPlace(existing, cat);
            } else {
                grid.appendChild(createCategoryCard(cat));
            }
        });

        filterCategories();
    }

    async function fetchAndUpdateCategories() {
        try {
            const response = await fetch(apiUrl, {
                headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" },
                cache: "no-store",
            });
            if (!response.ok) return;
            const data = await response.json();
            const categories = data.categories || [];
            const signature = JSON.stringify(categories);
            if (signature !== lastSignature) {
                lastSignature = signature;
                syncCategoryDropdown(categories);
                reconcileCategories(categories);
            }
        } catch (err) {
            // Silently retry on next poll interval
        }
    }

    if (searchInput) {
        searchInput.addEventListener("input", filterCategories);
    }
    if (categorySelect) {
        categorySelect.addEventListener("change", filterCategories);
    }

    setInterval(() => {
        if (!document.hidden) {
            fetchAndUpdateCategories();
        }
    }, POLL_INTERVAL_MS);

    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) {
            fetchAndUpdateCategories();
        }
    });
});
