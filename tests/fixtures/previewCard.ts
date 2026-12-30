/**
 * A card whose own script draws a playable preview, in the shape of the card whose note lost its place: a named
 * figure of controls, and a script that draws the chosen picture's details and two banners, each with its caption.
 * "Live today" is drawn three times: as a control, as a detail and as today's banner's caption.
 */
export const PREVIEW_TITLE = "Choose the store listing";
export const PREVIEW_HEADING = "The new listing";
export const PREVIEW_NAME = "Playable preview of the store listing";
export const PREVIEW_CAPTION = "Live today";
export const PREVIEW_BANNER = "The banner in the store now: the harbour at night";
export const PREVIEW_PROPOSED_BANNER = "The proposed banner: the harbour at dawn";

/** Flat 240×60 PNGs: the picture viewer opens no SVG picture (`isViewablePictureSource`). */
const NIGHT =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAPAAAAA8AQMAAABisaUeAAAAA1BMVEURIjOi/NOrAAAAF0lEQVR42mNgGAWjYBSMglEwCkYBOQAAB0QAAaBR3r0AAAAASUVORK5CYII=";
const DAWN =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAPAAAAA8AQMAAABisaUeAAAAA1BMVEWImare3AxHAAAAF0lEQVR42mNgGAWjYBSMglEwCkYBOQAAB0QAAaBR3r0AAAAASUVORK5CYII=";

const control = (label: string, name: string, choices: readonly string[]) =>
  `<div class="row"><span>${label}</span><div data-ctl="${name}">${choices
    .map(
      (choice, index) =>
        `<button type="button" data-v="${choice}" aria-pressed="${index === 0}">${choice}</button>`,
    )
    .join("")}</div></div>`;

export const PREVIEW_BODY = `<p>The listing's pictures are ready. Try them in the preview.</p>
<h3>${PREVIEW_HEADING}</h3>
<figure aria-label="${PREVIEW_NAME}">
<div class="controls">${control("SHOW", "show", ["Proposed", PREVIEW_CAPTION])}${control("DEVICE", "device", ["Phone", "Tablet"])}</div>
<div data-out="strip">The preview draws the pictures here.</div>
<div><div data-out="info"></div></div>
<div data-out="banners"></div>
<figcaption>Nothing here changes the store.</figcaption>
</figure>
<script>
const chosen = { show: "Proposed", device: "Phone", picture: "Harbour" };
const out = (name) => document.querySelector('[data-out="' + name + '"]');
function draw() {
  document.querySelectorAll("[data-ctl] button").forEach((button) => {
    button.setAttribute("aria-pressed", String(chosen[button.parentElement.dataset.ctl] === button.dataset.v));
  });
  out("strip").innerHTML = ["Harbour", "Crew"].map((name) =>
    '<button type="button" data-picture="' + name + '" aria-label="Show ' + name + ' large"' + (chosen.picture === name ? ' aria-current="true"' : "") + '>' + name + '</button>').join("");
  out("info").innerHTML = "<h4>Picture: " + chosen.picture + "</h4><dl><dt>${PREVIEW_CAPTION}</dt><dd>A half-empty screen</dd><dt>Shown on</dt><dd>" + chosen.device + "</dd></dl>";
  out("banners").innerHTML = '<div><img alt="${PREVIEW_BANNER}" src="${NIGHT}"><span class="caption">${PREVIEW_CAPTION}</span></div>'
    + '<div><img alt="${PREVIEW_PROPOSED_BANNER}" src="${DAWN}"><span class="caption">Proposed</span></div>';
}
document.querySelector("figure").addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.dataset.picture) chosen.picture = button.dataset.picture;
  else chosen[button.parentElement.dataset.ctl] = button.dataset.v;
  draw();
});
draw();
</script>`;
