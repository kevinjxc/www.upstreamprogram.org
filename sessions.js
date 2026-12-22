/* UPDATE SESSION DETAILS HERE.
   Everything on the site that mentions a session date, time, place or topic reads from this
   one list (home page, STREAM page, and the Apply page's session lines and agreements).
   Change a value below and every page updates; no other file needs editing. */
window.UPSTREAM_SESSIONS = {
    labs: {                          // STREAM Labs (in person)
        topic: "The Engineering Lab",
        date: "June 26",
        year: "2027",                // used in the Apply page agreement
        time: "12–3 PM",
        place: "Beacon Hill Library"
    },
    live: {                          // LiveSTREAMs (online)
        topic: "Artificial Intelligence",
        date: "June 27",
        year: "2027",
        time: "1–2 PM",
        place: "Online Meeting Link"
    },
    tutoring: {                      // Online Tutoring availability
        weekdays: "After 4 PM",
        weekends: "After 9 AM"
    }
};

(function () {
    var data = window.UPSTREAM_SESSIONS;
    Object.keys(data).forEach(function (k) {
        if (data[k].date) data[k].fullDate = data[k].date + (data[k].year ? ", " + data[k].year : "");
    });
    document.querySelectorAll("[data-session]").forEach(function (el) {
        var path = el.getAttribute("data-session").split(".");
        var value = data[path[0]] && data[path[0]][path[1]];
        if (value) el.textContent = value;
    });
})();
