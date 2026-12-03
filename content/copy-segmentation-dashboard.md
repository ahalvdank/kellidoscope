---
title: Segmentation dashboard | Andrew Kell
description: Andrew Kell built the original dashboard in Tableau; this page rebuilds it on synthetic data, with a map that drills from the whole US through states and three-digit ZIP code areas to counties, industry and company tables, and rankings of top and bottom performers.
disclaimer: Rebuilt on synthetic data. The original was a Tableau workbook and is confidential.
---

I built a segmentation dashboard in Tableau in spring 2024 for an industrial supplier. FP&A, senior leadership and others used it, as did customer service and marketing, who managed customer accounts and tracked performance. It was self-serve, and for the roughly 100-person customer service department it replaced manual pulls from a legacy mainframe. The version on this page is a rebuild on synthetic data, so you can try the interaction yourself.

## The questions it answers

The main question: how do the performance measures (revenue, orders, lines per order and profit) vary with a customer's industry, a customer's location, or both? Two supporting questions follow from it.

1. **Where is there saturation, and where is there growth potential?** By location: across states, across the three-digit ZIP code areas in a state, and down to a county.
2. **How is activity changing over time?** In the short term, as the change and percent change from the prior year. In the long term, as the change over five years and the five-year compound annual growth rate (CAGR).

## How to read

Pick a measure and a quarter, then move through the three tabs.

- **Geography.** The map starts at the whole US. Click a state to see its three-digit ZIP code (ZIP3) areas, click a ZIP3 to see its counties, and click a county to see its industries and trends. A breadcrumb moves back up, and the list below the map reaches the same places from the keyboard. A table next to the map, or under it on narrow screens, lists the measure by industry for the current place.
- **Industries.** Click an industry to see its companies in the current place and how each is doing. A long list shows its first 100 in table order. Back returns to the industries.
- **Top / Bottom N.** Rank customers or industries, Top or Bottom, 5, 10 or 20 at a time, in the current place. Whole US resets the place.

Every table has columns for the measure, its change and percent change from the prior year, and its change and compound annual growth rate over five years. Clicking one of the measure and change column headers sorts by that column; on the Geography tab it also recolours the map. On Top / Bottom N, a header click re-ranks by that column, and clicking the selected one switches between Top and Bottom. Choosing an industry in the industry filter narrows the map and the customer rankings to that industry; it does not apply to the industry table or the industry rankings. Return to geography goes back to the map, clears the industry filter and closes an open industry.

## Design decisions

- **Hue on the map.** On the original's map I used hue as the pre-attentive attribute, with value labels for magnitude.
- **Short-term and long-term change together.** The questions asked for both, so the prior-year columns sit next to the five-year columns, and a segment's change this year can be read against its longer trend.
- **Drill-downs.** The map goes from the whole US to a state, a ZIP3 and a county; an industry opens to its companies; and Top N and Bottom N cover both customers and industries.
- **Sort on the column header.** The measure and change column headers sort the table.

This rebuild also adds:

- **A caption sentence.** A live sentence restates the selections in plain words, so a reader does not have to work out the current view from the controls.
- **Trends on hover.** Hovering over or focusing a row shows its measure over time above the table.
- **A quarter select.** The period can be changed, so the view is not fixed to the latest quarter.

## My role

I built the original dashboard myself, in Tableau. I also cleaned and restructured the data behind it and built a scheduled refresh. This page is a rebuild on synthetic data.

## What this page leaves out

It leaves out the real data and the real names. The dashboard is rebuilt on synthetic data, and the company names are invented. The original's drill-downs by branch ownership territory are not rebuilt here. The map uses public US Census boundaries. ZIP3 areas and counties do not nest, so a ZIP3 view shades each county by its part inside that ZIP3, and choosing a county shows the whole county. On the state and ZIP3 views, land with no ZIP code data, including most of Alaska, is hatched as no data. The periods are fictional; Q4 Y6 is the latest quarter.
