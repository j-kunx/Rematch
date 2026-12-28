<script>
  // The bingo card: the clock on the stub, the words below. Clicking a word takes the photo.
  import { onDestroy } from "svelte";
  import CameraIcon from "@lucide/svelte/icons/camera";
  import CheckIcon from "@lucide/svelte/icons/check";
  import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";
  import ChevronUpIcon from "@lucide/svelte/icons/chevron-up";
  import MaximizeIcon from "@lucide/svelte/icons/maximize";
  import { map } from "$lib/components/Map.svelte";
  import { api } from "$lib/js/api";
  import { capitalize, clock, joinNames } from "$lib/js/format";
  import { showToast } from "$lib/js/toast";

  /** Shows a fullscreen button if set. */
  export let onFullscreen = undefined;

  const CONTINENTS = {
    AF: "Africa",
    AN: "Antarctica",
    AS: "Asia",
    EU: "Europe",
    NA: "North America",
    OC: "Oceania",
    SA: "South America",
  };
  const placeName = ({ key, val }) =>
    key === "continentCode"
      ? CONTINENTS[val] ?? val
      : new Intl.DisplayNames("en", { type: "region" }).of(val);

  let right = Boolean(localStorage.getItem("switch"));
  let open = true;
  let endDialog;

  $: round = $api.game?.currentPhase;
  $: words = round?.words ?? [];
  $: found = new Set(
    round?.captures?.filter((capture) => capture.player.id === $api.player.id).map((capture) => capture.word)
  );

  const secondsLeft = (end) =>
    Math.max(0, Math.ceil((end - (Date.now() - api.timeDelta)) / 1000)) || 0;
  let left = secondsLeft($api.game?.currentPhase.gameEndTime);
  const timer = setInterval(() => (left = secondsLeft(round?.gameEndTime)), 250);
  onDestroy(() => clearInterval(timer));

  function takePhoto(i) {
    const streetView = $map.map?.getStreetView();
    if (!streetView?.pano || !streetView.position) {
      showToast("Open Street View first, then take the photo");
      return;
    }
    round.addCapture(i, {
      pano: { pano: streetView.pano, pov: streetView.pov },
      position: { lat: streetView.position.lat(), long: streetView.position.lng() },
    });
  }
  function maybeEnd() {
    if (endDialog.returnValue === "end") round?.endGame();
  }
  function askToEnd() {
    endDialog.returnValue = "";
    endDialog.showModal();
  }
</script>

{#if round}
  <aside class="ticket" class:right class:folded={!open} aria-label="Words to find">
    <div class="stub" class:hurry={left <= 60}>
      <div>
        <div class="clock" role="timer">{clock(left)}</div>
        <p>{found.size} of {words.length} found</p>
        {#if round.restriction}<p>Only in {placeName(round.restriction)}</p>{/if}
        {#if round.excluded?.length > 2}<p>Not in the {round.excluded.length} red countries</p>
        {:else if round.excluded?.length}<p>Not in {joinNames(round.excluded.map((val) => placeName({ key: "countryCode", val })))}</p>{/if}
      </div>
      {#if onFullscreen}
        <button class="key" title="Fullscreen" aria-label="Fullscreen" on:click={onFullscreen}><MaximizeIcon /></button>
      {/if}
      <button
        class="key"
        title={open ? "Hide words" : "Show words"}
        aria-label={open ? "Hide words" : "Show words"}
        aria-expanded={open}
        on:click={() => (open = !open)}
      >
        {#if open}<ChevronUpIcon />{:else}<ChevronDownIcon />{/if}
      </button>
    </div>
    {#if open}
      <div class="seats">
        <ul>
          {#each words as { word }, i}
            <li>
              <button
                class="find"
                aria-pressed={found.has(i)}
                title={found.has(i) ? "Take this photo back" : "Take a photo"}
                on:click={() => takePhoto(i)}
              >
                <span>{capitalize(word)}</span>
                <i>{#if found.has(i)}<CheckIcon />{:else}<CameraIcon />{/if}</i>
              </button>
            </li>
          {/each}
        </ul>
        {#if !found.size}
          <p class="hint">Look around in Street View and click a word when you see it.</p>
        {/if}
        {#if $api.isHost}
          <button class="link" on:click={askToEnd}>End round early</button>
        {/if}
      </div>
    {/if}
  </aside>

  <dialog bind:this={endDialog} on:close={maybeEnd} aria-labelledby="end-title">
    <form method="dialog">
      <h2 id="end-title">End the round for everyone?</h2>
      <p>You go on to vote on the photos taken so far.</p>
      <button class="btn go" value="end">End round</button>
      <!-- svelte-ignore a11y_autofocus -->
      <button class="btn" value="" autofocus>Keep playing</button>
    </form>
  </dialog>
{/if}

<style>
  .ticket {
    position: absolute;
    z-index: 2;
    top: 1rem;
    left: 1rem;
    display: flex;
    flex-direction: column;
    width: min(17rem, calc(100vw - 2rem));
    max-height: calc(100dvh - 5.5rem);
  }
  .right {
    right: 1rem;
    left: auto;
  }
  .stub {
    --key: var(--green-dark);
    display: flex;
    align-items: flex-start;
    gap: 0.4rem;
    padding: 0.9rem 0.9rem 1.1rem 1.2rem;
    transition: background 300ms;
  }
  .stub > div {
    flex: 1;
    min-width: 0;
  }
  .stub p {
    line-height: 1.3;
  }
  .hurry {
    --key: #a92a15;
    background: var(--red);
  }
  .folded .stub {
    padding-bottom: 0.9rem;
    border-radius: 12px;
    -webkit-mask: none;
    mask: none;
  }
  .clock {
    margin-bottom: 0.2rem;
    font: 3.2rem/1 Bagel, sans-serif;
    letter-spacing: 0.01em;
  }
  .seats {
    display: flex;
    flex-direction: column;
    min-height: 0;
    padding: 0.9rem 0.6rem 0.8rem;
  }
  ul {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }
  .find {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.8rem;
    width: 100%;
    min-height: 2.75rem;
    padding: 0.3rem 0.4rem 0.3rem 0.6rem;
    border-radius: 9px;
    font-weight: 650;
    line-height: 1.2;
    text-align: left;
  }
  .find:focus-visible {
    outline-offset: -3px;
  }
  .find:hover {
    background: color-mix(in srgb, var(--panel), #fff 8%);
  }
  .find span {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  i {
    display: grid;
    flex: none;
    place-items: center;
    width: 2.1rem;
    height: 2.1rem;
    border-radius: 7px;
    background: var(--page);
    color: var(--soft);
  }
  .find:hover i {
    color: var(--ink);
  }
  [aria-pressed="true"] i {
    background: var(--green);
    color: #fff;
  }
  i :global(.lucide) {
    width: 1.2rem;
  }
  .hint {
    padding: 0.5rem 0.6rem 0;
    color: var(--soft);
    font-size: 0.9375rem;
  }
  .link {
    align-self: flex-start;
    margin: 0.6rem 0.6rem 0.2rem;
  }
  @media (max-width: 860px) {
    .ticket {
      top: 0.6rem;
      left: 0.6rem;
      width: min(17rem, calc(100vw - 1.2rem));
      max-height: 60dvh;
    }
    .right {
      right: 0.6rem;
      left: auto;
    }
    .clock {
      font-size: 2.4rem;
    }
  }
</style>
