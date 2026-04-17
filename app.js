const runBtn = document.getElementById("runBtn");
const guideUrlInput = document.getElementById("guideUrl");
const fileNameInput = document.getElementById("fileName");
const statusEl = document.getElementById("status");

const CSV_HEADERS = [
  "id",
  "full_link",
  "latitude",
  "longitude",
  "name",
  "address",
  "category",
  "open_status",
  "hours",
];

function setStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.classList.toggle("error", isError);
}

function csvEscape(value) {
  const str = value == null ? "" : String(value);
  return `"${str.replaceAll('"', '""')}"`;
}

function toCsv(rows) {
  const lines = [CSV_HEADERS.map(csvEscape).join(",")];
  for (const row of rows) {
    lines.push(
      CSV_HEADERS.map((header) => csvEscape(row[header] ?? "")).join(","),
    );
  }
  return lines.join("\n");
}

function downloadTextFile(content, fileName) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function parsePlaceLink(placeHref) {
  const absoluteUrl = new URL(placeHref, "https://maps.apple.com");
  const coordinate = absoluteUrl.searchParams.get("coordinate") || "";
  const [latitude = "", longitude = ""] = coordinate
    .split(",")
    .map((v) => v.trim());

  return {
    full_link: absoluteUrl.toString(),
    latitude,
    longitude,
    name: absoluteUrl.searchParams.get("name") || "",
    address: absoluteUrl.searchParams.get("address") || "",
  };
}

function collectGuideItems(htmlText) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(htmlText, "text/html");
  const links = Array.from(
    doc.querySelectorAll(".mw-collection-list a.mw-place-link"),
  );

  if (links.length === 0) {
    throw new Error(
      "No places found. The page layout may have changed or source is unavailable.",
    );
  }

  return links.map((link, idx) => {
    const href = link.getAttribute("href") || "";
    const linkData = parsePlaceLink(href);
    const category =
      link.querySelector(".mw-place-category .mw-value")?.textContent?.trim() ||
      "";
    const openStatus =
      link.querySelector(".mw-place-open .mw-value")?.textContent?.trim() || "";
    const hours =
      link.querySelector(".mw-place-hours .mw-value")?.textContent?.trim() || "";

    return {
      id: idx + 1,
      ...linkData,
      category,
      open_status: openStatus,
      hours,
    };
  });
}

async function fetchGuideHtml(guideUrl) {
  const proxyUrl = `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(
    guideUrl,
  )}`;
  const response = await fetch(proxyUrl);

  if (!response.ok) {
    throw new Error(`Proxy fetch failed with status ${response.status}`);
  }

  return response.text();
}

async function runExport() {
  const guideUrl = guideUrlInput.value.trim();
  const fileName = (fileNameInput.value.trim() || "apple-maps-guide.csv").endsWith(
    ".csv",
  )
    ? fileNameInput.value.trim() || "apple-maps-guide.csv"
    : `${fileNameInput.value.trim()}.csv`;

  if (!guideUrl) {
    setStatus("Please paste an Apple Maps guide URL first.", true);
    return;
  }

  try {
    new URL(guideUrl);
  } catch {
    setStatus("Invalid URL.", true);
    return;
  }

  runBtn.disabled = true;
  setStatus("Fetching and parsing guide...");

  try {
    const htmlText = await fetchGuideHtml(guideUrl);
    const items = collectGuideItems(htmlText);
    const csv = toCsv(items);
    downloadTextFile(csv, fileName);
    setStatus(`Done. Exported ${items.length} places to ${fileName}.`);
  } catch (error) {
    setStatus(
      `Failed: ${error instanceof Error ? error.message : String(error)}`,
      true,
    );
  } finally {
    runBtn.disabled = false;
  }
}

runBtn.addEventListener("click", runExport);
