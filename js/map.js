(() => {

    const mapContainer = d3.select("#map-chart");

    mapContainer.html("");

    // Available data is January through September 2025
    const years = ["2025"];

    const months = [
        { value: "all", label: "All Months" },
        { value: "0", label: "January" },
        { value: "1", label: "February" },
        { value: "2", label: "March" },
        { value: "3", label: "April" },
        { value: "4", label: "May" },
        { value: "5", label: "June" },
        { value: "6", label: "July" },
        { value: "7", label: "August" },
        { value: "8", label: "September" }
    ];

    const colors = [
        "#4c9b72",
        "#e5c84b",
        "#ed914e",
        "#d95c59"
    ];

    const levels = [
        "Lower",
        "Moderate",
        "Higher",
        "Highest"
    ];

    // Build map interface
    mapContainer.html(`
        <div class="map-heading">
            <div>
                <h3>Pennsylvania SO₂ Monitoring</h3>
                <p>Explore reported SO₂ measurements across Pennsylvania</p>
            </div>

            <div class="map-filters">
                <label>
                    Select Year
                    <select id="map-year"></select>
                </label>

                <label>
                    Select Month
                    <select id="map-month"></select>
                </label>
            </div>
        </div>

        <div class="map-layout">

            <div class="map-panel">
                <div class="map-caption">MONITORING LOCATIONS</div>
                <svg id="pa-map" viewBox="0 0 650 480"></svg>
                <div id="map-popup" class="map-popup"></div>
            </div>

            <aside class="map-sidebar">
                <h3>Reading the map</h3>
                <p>
                    Each dot represents a facility where SO₂
                    measurements were recorded.
                    Select a dot to view its information.
                </p>

                <div class="legend-title">REPORTED SO₂ LEVELS</div>
                <div id="map-legend"></div>

                <div class="map-note">
                    Levels are grouped relative to the
                    measurements in the selected period.
                </div>
            </aside>

        </div>

        <div class="map-footer">
            <span id="map-date-label"></span>
            <span>SO₂ = Sulfur Dioxide | Unit: lbs/hr</span>
        </div>
    `);

    // Populate dropdowns
    const yearSelect = d3.select("#map-year");
    const monthSelect = d3.select("#map-month");

    yearSelect.selectAll("option")
        .data(years)
        .enter()
        .append("option")
        .attr("value", d => d)
        .text(d => d);

    monthSelect.selectAll("option")
        .data(months)
        .enter()
        .append("option")
        .attr("value", d => d.value)
        .text(d => d.label);

    // Load map and data
    Promise.all([
        d3.json("https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json"),
        d3.csv("data/so2_locations.csv"),
        d3.csv("data/so2_emissions.csv", d => ({
            facility: d["Facility Name"],
            amount: +d.Amount,
            unit: d["Unit of Measure"],
            date: d3.timeParse("%m/%d/%Y")(d["Report Date"])
        }))
    ])
    .then(([topology, locations, emissions]) => {

        // Convert US map data
        const states = topojson.feature(
            topology,
            topology.objects.states
        );

        const pennsylvania = states.features.find(
            d => String(d.id).padStart(2, "0") === "42"
        );

        if (!pennsylvania) {
            throw new Error("Pennsylvania could not be found.");
        }

        // Only use lbs/hr measurements
        const filteredEmissions = emissions.filter(d =>
            d.unit === "lbs/hr" &&
            d.date &&
            Number.isFinite(d.amount)
        );

        // Map projection
        const svg = d3.select("#pa-map");

        const projection = d3.geoMercator()
            .fitExtent(
                [[25, 25], [625, 455]],
                pennsylvania
            );

        const path = d3.geoPath(projection);

        // Draw Pennsylvania
        svg.append("path")
            .datum(pennsylvania)
            .attr("d", path)
            .attr("fill", "#f7f7ed")
            .attr("stroke", "#9ca995")
            .attr("stroke-width", 2);

        // Add state name
        svg.append("text")
            .attr("x", 325)
            .attr("y", 245)
            .attr("text-anchor", "middle")
            .attr("fill", "#a4aa9b")
            .attr("font-size", 18)
            .attr("letter-spacing", 5)
            .text("PENNSYLVANIA");

        // Convert location coordinates
        locations.forEach(d => {
            d.Latitude = +d.Latitude;
            d.Longitude = +d.Longitude;
        });

        // Create marker layer
        const markerLayer = svg.append("g");

        // Filter and average data for selected period
        function updateMap() {

            const selectedYear = +yearSelect.property("value");
            const selectedMonth = monthSelect.property("value");

            const selectedData = filteredEmissions.filter(d => {
                const correctYear =
                    d.date.getFullYear() === selectedYear;

                const correctMonth =
                    selectedMonth === "all" ||
                    d.date.getMonth() === +selectedMonth;

                return correctYear && correctMonth;
            });

            // Calculate average measurement per facility
            const averages = d3.rollup(
                selectedData,
                values => ({
                    average: d3.mean(values, d => d.amount),
                    count: values.length,
                    latestDate: d3.max(values, d => d.date)
                }),
                d => d.facility
            );

            // Join averages to locations
            const mapData = locations.map(location => {
                const result = averages.get(location["Facility Name"]);

                return {
                    ...location,
                    average: result ? result.average : null,
                    count: result ? result.count : 0,
                    latestDate: result ? result.latestDate : null
                };
            });

            const available = mapData.filter(d =>
                d.average !== null
            );

            // Group values into four relative levels
            const colorScale = available.length
                ? d3.scaleQuantile()
                    .domain(available.map(d => d.average))
                    .range(colors)
                : null;

            // Draw markers
            const dots = markerLayer.selectAll("circle")
                .data(mapData, d => d["Facility Name"]);

            dots.exit().remove();

            dots.enter()
                .append("circle")
                .merge(dots)
                .attr("cx", d =>
                    projection([d.Longitude, d.Latitude])[0]
                )
                .attr("cy", d =>
                    projection([d.Longitude, d.Latitude])[1]
                )
                .attr("r", d => d.average === null ? 5 : 8)
                .attr("fill", d =>
                    d.average === null
                        ? "#b7bdb2"
                        : colorScale(d.average)
                )
                .attr("stroke", "white")
                .attr("stroke-width", 2)
                .style("cursor", "pointer")
                .on("click", function(event, d) {

                    markerLayer.selectAll("circle")
                        .attr("stroke-width", 2);

                    d3.select(this)
                        .attr("stroke", "#193d32")
                        .attr("stroke-width", 3);

                    const popup = d3.select("#map-popup");

                    if (d.average === null) {
                        popup.html(`
                            <button class="popup-close">×</button>
                            <h3>${d["Facility Name"]}</h3>
                            <p>${d["County Name"]} County, PA</p>
                            <p>No SO₂ measurements found for this period.</p>
                        `);
                    } else {
                        const color = colorScale(d.average);
                        const level = levels[colors.indexOf(color)];

                        popup.html(`
                            <button class="popup-close">×</button>
                            <h3>${d.City || d["Facility Name"]}</h3>
                            <p>${d["County Name"]} County, PA</p>
                            <hr>
                            <div class="popup-value">
                                ${d3.format(".2f")(d.average)}
                                <small>lbs/hr SO₂</small>
                            </div>
                            <span class="level-tag"
                                style="background:${color}">
                                ${level} level
                            </span>
                            <p>Measurements: ${d.count}</p>
                            <p>Latest measurement:
                                ${d3.timeFormat("%B %d, %Y")(d.latestDate)}
                            </p>
                            <small>Average reported measurement for the selected period.</small>
                        `);
                    }

                    popup.style("display", "block");

                    popup.select(".popup-close")
                        .on("click", () => {
                            popup.style("display", "none");
                            markerLayer.selectAll("circle")
                                .attr("stroke", "white")
                                .attr("stroke-width", 2);
                        });
                });

            // Update legend counts
            const counts = colors.map(color =>
                available.filter(d => colorScale(d.average) === color).length
            );

            d3.select("#map-legend").html("");

            colors.forEach((color, i) => {
                d3.select("#map-legend")
                    .append("div")
                    .attr("class", "legend-row")
                    .html(`
                        <span class="legend-dot"
                            style="background:${color}"></span>
                        <div>
                            <strong>${levels[i]}</strong>
                            <small>Relative SO₂ level</small>
                        </div>
                        <span class="legend-count">${counts[i]}</span>
                    `);
            });

            const monthLabel = months.find(
                d => d.value === selectedMonth
            ).label;

            d3.select("#map-date-label")
                .text(
                    selectedMonth === "all"
                        ? `2025 • All available months • ${available.length} facilities`
                        : `${monthLabel} 2025 • ${available.length} facilities`
                );

            d3.select("#map-popup")
                .style("display", "none");

            console.log("Map updated:", monthLabel, available.length);
        }

        // Update when dropdown changes
        yearSelect.on("change", updateMap);
        monthSelect.on("change", updateMap);

        // Initial map
        updateMap();

    })
    .catch(error => {
        console.error("Map error:", error);

        mapContainer.append("p")
            .style("color", "red")
            .text("Map could not load. Check the browser console.");
    });

})();
