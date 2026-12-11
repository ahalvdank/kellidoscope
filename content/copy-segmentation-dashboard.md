---
title: Segmentation dashboard | Andrew Kell
description: Andrew Kell built the original dashboard in Tableau; this page shows it on synthetic data, with a map that drills from the whole US through states and three-digit ZIP code areas to counties, industry and company tables, and rankings of top and bottom performers.
disclaimer: Synthetic data and invented company names. The original is confidential.
---

I built a segmentation dashboard in Tableau in spring 2024 for an industrial supplier, and it is still in use. FP&A, senior leadership and others used it, as did customer service and marketing, who managed customer accounts and tracked performance. It was self-serve, and for the roughly 100-person customer service department it replaced manual pulls from a legacy mainframe.

## How to use it

- **Map.** On Geography, start at the whole US and click a state, then a three-digit ZIP code (ZIP3) area, then a county. The breadcrumb leads back up. From the keyboard, use the list below the map.
- **Industries.** On this tab, click an industry to see its companies in the current place.
- **Top / Bottom N.** Rank customers or industries in the current place: Top or Bottom, 5, 10 or 20.
- **Sorting.** Click a measure or change column header to sort by it; on Geography it also recolors the map. Click it again to reverse the order, which on Top / Bottom N switches between Top and Bottom.
- **Trends.** Hover over or focus a table row to see its measure over time above the table.

## My role

I built the original dashboard myself, in Tableau. I also cleaned and restructured the data behind it and built a scheduled refresh.

## The questions it answers

The main question was how the performance measures (revenue, orders, lines per order and profit) vary with a customer's industry, location or both. Two supporting questions followed.

1. **Where is there saturation, and where is there growth potential?** By location: across states, across the three-digit ZIP code areas in a state, and down to a county.
2. **How is activity changing over time?** In the short term, as the change and percent change from the prior year. In the long term, as the change over five years and the five-year compound annual growth rate (CAGR).

## Design decisions

- **Hue on the map.** On the original's map I used hue as the pre-attentive attribute, with value labels for magnitude.
- **Short-term and long-term change together.** The questions asked for both, so the prior-year columns sit next to the five-year columns, and a segment's change this year can be read against its longer trend.
- **Drill-downs.** The map goes from the whole US to a state, a ZIP3 and a county; an industry opens to its companies; and Top N and Bottom N cover both customers and industries.

## About this data

- The data is synthetic and the company names are invented. Periods are fictional; Q4 Y6 is the latest quarter.
- The map uses public US Census boundaries. ZIP3 areas and counties do not nest: a ZIP3 view shades each county by its part inside that ZIP3, and choosing a county shows the whole county.
- On the state and ZIP3 views, land with no ZIP code data, including most of Alaska, is hatched as no data.
- The original also drilled down by branch ownership territory, which this page does not include.
