const margin = { top: 30, right: 40, bottom: 60, left: 70 };
const width = 900 - margin.left - margin.right;
const height = 450 - margin.top - margin.bottom;

const svg = d3.select("#timeline-chart")
    .html("")
    .append("svg")
    .attr("viewBox", `0 0 900 450`)
    .attr("width", "100%")
    .attr("height", "auto");

const chart = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

chart.append("text")
    .attr("x", width / 2)
    .attr("y", -5)
    .attr("text-anchor", "middle")
    .attr("fill", "#193d32")
    .style("font-family", "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif")
    .style("font-size", "20px")
    .style("font-weight", "bold")
    .text("Sulfur Dioxide Emissions Across Sites in Pennsylvania (CEMS)");

d3.csv("data/timeline.csv", d => ({
    date: d3.timeParse("%Y-%m-%d")(d["Report Date"]),
    amount: +d.Amount
})).then(data => {

    data = data.filter(d => d.date && Number.isFinite(d.amount));

    const highest = data.reduce((a, b) =>
        a.amount > b.amount ? a : b
    );
    const lowest = data.reduce((a, b) =>
        a.amount < b.amount ? a : b
    );



    const x = d3.scaleTime()
        .domain(d3.extent(data, d => d.date))
        .range([0, width]);

    const y = d3.scaleLinear()
        .domain([0, d3.max(data, d => d.amount) * 1.1])
        .nice()
        .range([height, 0]);

    chart.append("g")
        .attr("transform", `translate(0,${height})`)
        .call(d3.axisBottom(x));

    chart.append("g")
        .call(d3.axisLeft(y));

    const line = d3.line()
        .x(d => x(d.date))
        .y(d => y(d.amount));


    const path = chart.append("path")
        .datum(data)
        .attr("fill", "none")
        .attr("stroke", "#255d46")
        .attr("stroke-width", 3)
        .attr("d", line);

    const MaxLen = path.node().getTotalLength();

    path
        .attr("stroke-dasharray", MaxLen)
        .attr("stroke-dashoffset", MaxLen)
        .transition()
        .duration(5525)
        .attr("stroke-dashoffset", 0);


    const tooltip = d3.select("#timeline-chart")
        .append("div")
        .style("position", "absolute")
        .style("background", "white")
        .style("padding", "8px")
        .style("border", "1px solid #af7070")
        .style("pointer-events", "none")
        .style("opacity", 0);

    chart.append("rect")
        .attr("width", width)
        .attr("height", height)
        .attr("fill", "transparent")
        .on("mousemove", function (event) {
            const [mx, my] = d3.pointer(event, this);
            const date = x.invert(mx);
            const d = data.reduce((a, b) =>
                Math.abs(b.date - date) < Math.abs(a.date - date) ? b : a
            );
            if (Math.abs(x(d.date) - mx) < 20 && Math.abs(y(d.amount) - my) < 20) {
                tooltip.style("opacity", 1)
                    .html(`${d3.timeFormat("%m/%d/%y")(d.date)}<br>Emissions: ${d.amount.toFixed(2)} lbs/hr`)
                    .style("left", `${mx + margin.left + 15}px`)
                    .style("top", `${my + margin.top - 60}px`);
            } else {
                tooltip.style("opacity", 0);
            }
        })

    chart.append("circle")
        .attr("cx", x(highest.date))
        .attr("cy", y(highest.amount))
        .attr("r", 6)
        .attr("fill", "red");

    chart.append("circle")
        .attr("cx", x(lowest.date))
        .attr("cy", y(lowest.amount))
        .attr("r", 6)
        .attr("fill", "green");

    chart.append("text")
        .attr("x", width / 2)
        .attr("y", height + 50)
        .attr("fill", "#193d32")
        .style("font-family", "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif")
        .attr("text-anchor", "middle")
        .text("Date By Month");

    chart.append("text")
        .attr("transform", "rotate(-90)")
        .attr("x", -height / 2)
        .attr("y", -50)
        .attr("fill", "#193d32")
        .style("font-family", "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif")
        .attr("text-anchor", "middle")
        .text("Average SO₂ emissions (lbs/hr)");



}).catch(error => console.error("Timeline error:", error));

