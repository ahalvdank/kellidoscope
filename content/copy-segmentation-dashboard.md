---
title: Segmentation dashboard | Andrew Kell
description: Andrew Kell built the original dashboard in Tableau; this page rebuilds it on synthetic data, with a map by three-digit ZIP code and a sortable table for comparing customer activity by industry and geography.
disclaimer: Rebuilt on synthetic data. The original was a Tableau workbook and is confidential.
---

The commercial problem is territory coverage: which industries an industrial supplier is winning in each area, down to three-digit ZIP codes, and which are under-served and have room to grow. I built the original dashboard in Tableau; its audience included finance planning and analysis, senior leadership, and the customer service and marketing staff who managed customer accounts. This page is a rebuild on synthetic data: filter the map by industry, sort the table by any measure, and read a caption that restates the current view.

## The questions it answers

The main question: how do the performance measures (revenue, orders, lines per order and profit) vary with a customer's industry, a customer's location, or both? Three supporting questions follow from it.

1. **Where is customer activity within a state, and how is it dispersed?** The answer helps judge saturation and growth potential.
2. **How is activity changing over time?** In the short term, as the change and percent change from the prior year. In the long term, as the change over five years and the five-year compound annual growth rate (CAGR).
3. **Which industries are the best customers in a state?** Which have room for growth and which are saturated, and is that segmentation consistent with external economic data on the industries in that state?

## How to read

Pick a state, a measure and a quarter. The map shades each three-digit ZIP code area, and the table lists the same measure by industry, with columns for the change from the prior year and from five years ago. Click a column header to sort the table by that column and recolour the map by it; the sort buttons switch between descending and ascending order. Choosing an industry filters the map to that industry. Hover over or focus a table row to see a line chart of the measure over time for that industry. A caption sentence restates the current selections in plain words.

## Design decisions

- **Hue on the map.** I used hue as the pre-attentive attribute, with value labels on the original's map for the exact figures, so the eye finds high and low areas before reading any number.
- **Short-term and long-term change together.** The questions asked for both, so this table shows the prior-year columns next to the five-year columns, and a segment's change this year can be read against its longer trend.
- **Sort on the column header.** Clicking a column header sorts the table and recolours the map by that column, so the map and the table show the same thing.

This rebuild also adds:

- **A caption sentence.** A live sentence restates the selections in plain words, so a reader does not have to work out the current view from the controls.
- **A line chart on hover.** Hovering over an industry shows its measure over time, so its history is one gesture away without another chart on the page.
- **A quarter select.** The period can be changed, so the view is not fixed to the latest quarter.

## My role

I built the original dashboard myself, in Tableau; this page is a rebuild on synthetic data. It was one view of a larger segmentation project; the project's other views are not part of this page.

## What this page leaves out

The segmentation project had other views, and they are not shown here. The dashboard is rebuilt on synthetic data, with public ZIP-code boundaries from the US Census for three states (Ohio, Georgia and Pennsylvania). The periods are fictional; Q4 Y6 is the latest quarter. The numbers, industries, columns and tables here are synthetic.
