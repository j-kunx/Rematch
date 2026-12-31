<script>
  import { onDestroy } from "svelte";
  import { writable } from "svelte/store";
  import ArrowLeftIcon from "@lucide/svelte/icons/arrow-left";
  import ArrowRightIcon from "@lucide/svelte/icons/arrow-right";
  import EyeOffIcon from "@lucide/svelte/icons/eye-off";
  import HeartIcon from "@lucide/svelte/icons/heart";
  import ImageIcon from "@lucide/svelte/icons/image";
  import MapPinIcon from "@lucide/svelte/icons/map-pin";
  import RotateIcon from "@lucide/svelte/icons/rotate-cw";
  import XIcon from "@lucide/svelte/icons/x";
  import Location from "$lib/components/Location.svelte";
  import Person from "$lib/components/Person.svelte";
  import Timer, { currentTimer } from "$lib/components/Timer.svelte";
  import { api } from "$lib/js/api";
  import { capitalize, clock, embedUrl } from "$lib/js/format";
  import { shortcut } from "$lib/js/shortcut.js";

  let map = false;
  let reloads = 0;
  let showBlurred = {};
  let blurDialog;
  let oldIndex = 0;

  /** Guests see the host's photo, unless they switch that off to look through the photos on their own. */
  const unsync = writable({ enabled: false, index: 0 });

  const unsub = api.subscribe((s) => {
    if (!s.player) return;
    const phase = s.game?.currentPhase;
    if (phase?.captures?.length - 1 < $unsync.index) $unsync.index = phase.captureIndex;
    if (!$unsync.enabled && phase?.captureIndex !== oldIndex) map = false;
    oldIndex = phase?.captureIndex;
  });
  onDestroy(unsub);

  const phase = () => api.game.currentPhase;

  $: isHost = $api.isHost;
  // A guest who becomes host leads from here on.
  $: if (isHost && $unsync.enabled) $unsync.enabled = false;
  $: captures = $api.game.currentPhase.captures;
  $: captureIndex = $unsync.enabled ? $unsync.index : $api.game.currentPhase.captureIndex;
  $: capture = captures[captureIndex];
  $: word = capitalize($api.game.currentPhase.words[capture.word].word);
  $: last = captureIndex === captures.length - 1;
  $: blurred = capture.nsfw && !showBlurred[captureIndex];
  $: foundAfter = `Found after ${clock(capture.time)}`;

  $: keep = capture.voting.keep.length;
  $: remove = capture.voting.remove.length;
  $: votes = keep + remove;
  $: keepVoted = keep > remove;
  $: myVote = capture.voting.keep.includes($api.player.id)
    ? "keep"
    : capture.voting.remove.includes($api.player.id)
      ? "remove"
      : undefined;

  // With this on, going on also keeps or removes the photo. For guests it votes.
  let decide = Boolean(localStorage.getItem("keepAndRemove"));
  $: decide ? localStorage.setItem("keepAndRemove", "1") : localStorage.removeItem("keepAndRemove");

  const setSync = (on) => {
    const { captureIndex: hostIndex } = phase();
    if ($unsync.enabled && $unsync.index !== hostIndex) map = false;
    $unsync = { enabled: !on, index: hostIndex };
  };

  const goBack = () => {
    if (isHost) {
      phase().setCaptureIndex(captureIndex - 1);
      currentTimer.reset();
    } else {
      $unsync.index--;
    }
    map = false;
  };
  const goNext = (removed) => {
    if (isHost) {
      if (decide) phase().removeCapture(removed, captureIndex);
      if (last) phase().goToScore();
      else phase().setCaptureIndex(captureIndex + 1);
      currentTimer.reset();
    } else {
      if (decide) phase().vote(removed ? "remove" : "keep", captureIndex);
      $unsync.index++;
    }
    map = false;
  };
  const acceptVote = () => {
    phase().removeCapture(!keepVoted, captureIndex);
    if (last) phase().goToScore();
    else phase().setCaptureIndex(captureIndex + 1);
    map = false;
  };

  let blurIndex;
  const askToBlur = () => {
    blurIndex = captureIndex;
    blurDialog.returnValue = "";
    blurDialog.showModal();
  };
  const maybeBlur = () => {
    if (blurDialog.returnValue === "blur") phase().hideCapture(blurIndex);
  };
</script>

<dialog bind:this={blurDialog} on:close={maybeBlur} aria-labelledby="blur-title">
  <form method="dialog">
    <h2 id="blur-title">Blur this photo for everyone?</h2>
    <p>Each player can still choose to show it.</p>
    <button class="btn go" value="blur">Blur photo</button>
    <button class="btn" value="">Cancel</button>
  </form>
</dialog>

<div class="voting">
  <div class="top">
    <h1>{word}</h1>
    <span class="count">{captureIndex + 1} of {captures.length}</span>
    <div class="tools">
      <button class="tool" title={map ? "Show photo" : "Show on map"} disabled={capture.removed && !map} on:click={() => (map = !map)}>
        {#if map}<ImageIcon /><span>Show photo</span>{:else}<MapPinIcon /><span>Show on map</span>{/if}
      </button>
      <button class="tool" title="Reload photo" disabled={map || capture.removed} on:click={() => reloads++}><RotateIcon /><span>Reload</span></button>
      <button class="tool" title="Blur for everyone" disabled={map || capture.removed || capture.nsfw} on:click={askToBlur}><EyeOffIcon /><span>Blur</span></button>
    </div>
  </div>

  <div class="photo">
    {#if map}
      {#key captureIndex}
        <Location lat={capture.pano.position.lat} long={capture.pano.position.long} />
      {/key}
    {:else if capture.removed}
      <div class="notice">
        <p>This photo was removed and gives no point.</p>
        {#if isHost}
          <button class="btn" on:click={() => phase().removeCapture(false, captureIndex)}>Bring it back</button>
        {/if}
      </div>
    {:else}
      {#key `${captureIndex} ${reloads}`}
        <iframe class:blurred title={`Photo of ${word}`} src={embedUrl(capture.pano)} allowfullscreen></iframe>
      {/key}
      {#if blurred}
        <div class="notice over">
          <p>A player blurred this photo.</p>
          <button class="btn" on:click={() => (showBlurred[captureIndex] = true)}>Show it to me</button>
        </div>
      {/if}
    {/if}
  </div>

  <div class="controls">
    <div class="finder">
      {#if capture.player}
        <Person player={capture.player} size="3.25rem" note={foundAfter} />
      {:else}
        <p>Secret voting<small>{foundAfter}</small></p>
      {/if}
    </div>

    <div class="vote">
      <button class="ballot yes" aria-pressed={myVote === "keep"} use:shortcut={{ code: "KeyW" }} on:click={() => phase().vote("keep", captureIndex)}>
        <HeartIcon /><span>Keep</span><kbd>W</kbd><b>{keep}</b>
      </button>
      <button class="ballot no" aria-pressed={myVote === "remove"} use:shortcut={{ code: "KeyS" }} on:click={() => phase().vote("remove", captureIndex)}>
        <XIcon /><span>Remove</span><kbd>S</kbd><b>{remove}</b>
      </button>
      <div class="tally" class:empty={!votes} aria-hidden="true"><span style:flex-grow={keep}></span><span style:flex-grow={remove}></span></div>
    </div>

    <div class="go-on">
      {#if isHost || $unsync.enabled}
        <button class="btn" title="Previous photo" aria-label="Previous photo" disabled={captureIndex === 0} use:shortcut={{ code: "KeyA" }} on:click={goBack}>
          <ArrowLeftIcon /><kbd>A</kbd>
        </button>
        {#if decide}
          <button class="btn" disabled={!isHost && last} use:shortcut={{ code: "KeyR" }} on:click={() => goNext(true)}>
            <XIcon />Remove, {last && isHost ? "scores" : "next"} <kbd>R</kbd>
          </button>
        {/if}
        <button class="btn" disabled={!isHost && last} use:shortcut={{ code: "KeyD" }} on:click={() => goNext(false)}>
          {#if decide}<HeartIcon />Keep, {last && isHost ? "scores" : "next"}{:else}{last && isHost ? "Final scores" : "Next"}<ArrowRightIcon />{/if}
          <kbd>D</kbd>
        </button>
      {:else}
        <p class="following">The host picks the photo</p>
      {/if}
      {#if isHost}
        <button
          class="btn go"
          class:keep={keepVoted}
          disabled={!votes}
          title="Does what most people voted for and goes on. A tie removes the photo."
          use:shortcut={{ code: "Space" }}
          on:click={() => {
            currentTimer.reset();
            acceptVote();
          }}
        >
          Accept vote{votes ? `: ${keepVoted ? "keep" : "remove"}` : ""} <kbd>Space</kbd>
        </button>
      {/if}
    </div>
  </div>

  <div class="extras">
    {#if isHost}
      <label title="This photo gives 2 points instead of 1">
        <input class="toggle" type="checkbox" role="switch" checked={capture.extrapoint} use:shortcut={{ code: "KeyF" }} on:change={(event) => phase().switchExtraVoteCapture(event.currentTarget.checked, captureIndex)} />
        Extra point <kbd>F</kbd>
      </label>
      <div class="wide"><Timer callback={acceptVote} /></div>
    {:else}
      <label title="Always shows the photo the host is on. Switch it off to look through the photos on your own.">
        <input class="toggle" type="checkbox" role="switch" checked={!$unsync.enabled} on:change={(event) => setSync(event.currentTarget.checked)} />
        Sync with host
      </label>
      {#if capture.extrapoint}<span class="bonus">This photo gives an extra point</span>{/if}
    {/if}
    {#if isHost || $unsync.enabled}
      <label class="wide" title={isHost ? "Keep or remove photos yourself, whatever the others voted" : "Vote and go to the next photo with one key"}>
        <input class="toggle" type="checkbox" role="switch" bind:checked={decide} />
        {isHost ? "Decide without the vote" : "Vote and go on at once"}
      </label>
    {/if}
  </div>
</div>

<style>
  .voting {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto auto;
    gap: 0.8rem;
    height: 100dvh;
    padding: 0.5rem 1rem 0.8rem;
  }
  .top {
    display: flex;
    align-items: center;
    gap: 0.2rem 0.9rem;
  }
  h1 {
    min-width: 0;
  }
  .count {
    flex: none;
    color: var(--soft);
    font-weight: 600;
  }
  .tools {
    display: flex;
    flex: none;
    gap: 0.4rem;
    margin-left: auto;
  }
  .tool {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 2.5rem;
    padding: 0 0.8rem;
    border-radius: 9px;
    background: var(--panel);
    font-weight: 600;
  }
  .tool:not(:disabled):hover {
    background: color-mix(in srgb, var(--panel), #fff 14%);
  }
  .tool:disabled {
    opacity: 0.4;
    cursor: default;
  }
  .tool :global(.lucide) {
    width: 1.1rem;
  }

  .photo {
    position: relative;
    isolation: isolate;
    overflow: hidden;
    border-radius: 12px;
    background: var(--panel);
  }
  .blurred {
    filter: blur(28px);
  }
  .notice {
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 1rem;
    height: 100%;
    padding: 1rem;
    font-weight: 650;
    text-align: center;
  }
  .over {
    position: absolute;
    inset: 0;
    background: #26272b99;
  }

  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.8rem 1.5rem;
  }
  .finder {
    flex: 1 1 11rem;
    min-width: 0;
  }
  .finder p {
    font-weight: 650;
  }
  .finder small {
    display: block;
    color: var(--soft);
    font-size: 0.9rem;
    font-weight: 500;
  }
  .vote {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.45rem 0.5rem;
  }
  .ballot {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 2.75rem;
    padding: 0 0.9rem;
    border-radius: 9px;
    background: var(--panel);
    font-weight: 700;
    transition: background 120ms;
  }
  .ballot:hover {
    background: color-mix(in srgb, var(--panel), #fff 14%);
  }
  .ballot :global(.lucide) {
    width: 1.2rem;
  }
  .ballot b {
    margin-left: auto;
    padding-left: 0.4rem;
    font: 1.5rem/1 Bagel, sans-serif;
  }
  .yes[aria-pressed="true"] {
    background: var(--green);
  }
  .no[aria-pressed="true"] {
    background: var(--red);
  }
  .tally {
    display: flex;
    grid-column: 1 / -1;
    height: 0.4rem;
    overflow: hidden;
    border-radius: 3px;
    background: var(--panel);
  }
  .tally span {
    flex: 0 1 0;
    transition: flex-grow 200ms;
  }
  .tally span:first-child {
    background: var(--green-light);
  }
  .tally span:last-child {
    background: var(--red-light);
  }
  .go-on {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 0.6rem;
    margin-left: auto;
  }
  .go-on .btn {
    min-height: 2.75rem;
  }
  .go-on .go {
    font-size: inherit;
  }

  .extras {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 1.8rem;
    padding-top: 0.7rem;
    border-top: 1px solid var(--panel);
    font-size: 0.9375rem;
  }
  .extras label {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    cursor: pointer;
  }
  .following {
    color: var(--soft);
  }
  .bonus {
    color: var(--green-text);
    font-weight: 650;
  }

  @media (max-width: 860px) {
    .voting {
      gap: 0.7rem;
      padding: 0.3rem 0.8rem calc(0.8rem + env(safe-area-inset-bottom));
    }
    .top {
      flex-wrap: wrap;
    }
    h1 {
      flex: 1 0 100%;
      font-size: 1.3rem;
    }
    .tools {
      gap: 0.3rem;
    }
    .tool {
      min-width: 2.75rem;
      min-height: 2.75rem;
      justify-content: center;
      padding: 0;
    }
    .tool span,
    .extras .wide {
      display: none;
    }
    .controls {
      flex-direction: column;
      align-items: stretch;
    }
    .finder {
      flex: none;
    }
    .go-on {
      margin-left: 0;
    }
    .go-on .btn {
      flex: 1 1 auto;
      padding-inline: 0.8rem;
    }
    .go-on .btn:first-child {
      flex: none;
    }
    .extras {
      padding-top: 0;
      border: 0;
    }
    .extras:not(:has(> :not(.wide))) {
      display: none;
    }
  }
</style>
