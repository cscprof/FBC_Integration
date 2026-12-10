document.addEventListener("DOMContentLoaded", () => {
    const searchInput = document.getElementById("globalSearch");
    const resultCount = document.getElementById("resultCount");
    const cards = Array.from(document.querySelectorAll(".user-card"));

    if(!searchInput || cards.length === 0) return;

    function filterPartners(){
        const query = searchInput.value.trim().toLowerCase();
        let count = 0;

        cards.forEach((card) => {
            const searchableElements = card.querySelectorAll(".searchable-text");
            const textToSearch = searchableElements.length > 0 ? Array.from(searchableElements).map((element) => element.textContent).join(" ").toLocaleLowerCase() : card.textContent.toLocaleLowerCase();
            const match = query === "" || textToSearch.includes(query);
            card.style.display = match ? "" : "none";
            if(match){
                count++;
            }
        });

        if(resultCount){
            resultCount.textContent = `${count} / ${cards.length} Partners`;
        }
    }
    searchInput.addEventListener("input", filterPartners);
    filterPartners();
});