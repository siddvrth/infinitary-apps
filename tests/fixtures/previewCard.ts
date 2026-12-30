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

/**
 * A preview whose script stacks what it draws: a heading alone over the icons, one that shares its box with a size,
 * then banners a caption's height apart, some with no name of their own or only their caption's.
 */
export const LAYOUTS_NAME = "Playable preview of the banners";
const banner = (name: string, at: string, caption: string) =>
  `<div><img alt="${name}" src="${NIGHT}"><br><span data-at="${at}">${caption}</span></div>`;
export const LAYOUTS_BODY = `<h3>${PREVIEW_HEADING}</h3>
<figure aria-label="${LAYOUTS_NAME}"><div data-out="banners"></div></figure>
<script>
document.querySelector('[data-out="banners"]').innerHTML = '<h4>Icons</h4><p>Two sizes, <b data-at="icons">one per theme</b></p>'
  + '<div><h4>Banner</h4><span>240 × 60</span></div><p>Shown on <b data-at="sized">every phone</b></p>'
  + '<div style="margin-top:40px">${banner("", "unnamed", PREVIEW_CAPTION)}${banner("Proposed", "repeated", "Proposed")}${banner("The harbour in snow", "winter", "Winter")}</div>'
  + '<div style="margin-top:40px"><img data-at="first" alt="The harbour in fog" src="${NIGHT}"><img alt="" src="${DAWN}"><p>Two old banners</p></div>'
  + '<div style="margin-top:40px"><button type="button" aria-label="Shuffle the banners"><span data-at="shuffle">Shuffle</span></button> <span data-at="beside">Tries another order</span></div>'
  + '<p style="margin-top:40px">When does it show?</p><div role="group"><span>After dark</span> <b data-at="grouped">in every city</b></div>'
  + '<fieldset style="margin-top:40px"><legend>Which banner leads?</legend><label><input type="radio"> Night</label> <label><input type="radio" checked> Dawn</label><p style="margin-top:40px">Dawn sells more <b data-at="asked">in winter</b></p></fieldset>';
</script>`;

/** A preview whose own controls, held in the saved card, are longer than the 240 characters a note quotes. */
export const LONG_PREVIEW_BODY = `<h3>${PREVIEW_HEADING}</h3>
<figure aria-label="${PREVIEW_NAME}">
  <div class="controls">${control("SHOW", "show", [
    "The banner on a tablet held sideways",
    "The banner on a tablet held upright",
    "The banner on a phone held sideways",
    "The banner on a phone held upright",
    "The three pictures under the banner",
    "The icon beside the name in a search",
    "The icon on the home screen at night",
  ])}</div>
  <div data-out="shown"></div>
</figure>
<script>
document.querySelector('[data-out="shown"]').innerHTML = "<p>${PREVIEW_CAPTION}</p>";
</script>`;
