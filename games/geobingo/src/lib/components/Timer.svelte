<script context="module">
  import Timer from "$lib/js/timer.js";
  export const currentTimer = new Timer(() => {}, 15);
</script>

<script>
  // Lets the host accept every vote after some seconds
  import { onDestroy } from "svelte";
  import MinusIcon from "@lucide/svelte/icons/minus";
  import PauseIcon from "@lucide/svelte/icons/pause";
  import PlayIcon from "@lucide/svelte/icons/play";
  import PlusIcon from "@lucide/svelte/icons/plus";
  import RotateIcon from "@lucide/svelte/icons/rotate-ccw";
  import { shortcut } from "$lib/js/shortcut.js";

  export let callback;
  $: currentTimer.callback = callback;

  let holding;
  const release = () => clearInterval(holding);
  /** Keeps counting while the button is held down. */
  const hold = (step) => {
    release();
    holding = setInterval(step, 100);
  };

  currentTimer.init();
  onDestroy(() => {
    release();
    currentTimer.destroy();
  });
</script>

<svelte:window on:pointerup={release} on:pointercancel={release} />

<div role="group" aria-label="Accept votes automatically">
  <button
    class="run"
    use:shortcut={{ code: "Enter" }}
    aria-pressed={$currentTimer.isRunning}
    title="Accepts the vote and goes on when the time is up. Going on yourself stops it."
    on:click={() => currentTimer.startPause()}
  >
    {#if $currentTimer.isRunning}<PauseIcon />{:else}<PlayIcon />{/if}
    <span>Accept votes after <b>{$currentTimer.remaining} s</b></span>
    <kbd>Enter</kbd>
  </button>
  <button class="key" title="Less time" aria-label="Less time" on:pointerdown={() => hold(() => currentTimer.minus())} on:click={() => currentTimer.minus()}><MinusIcon /></button>
  <button class="key" title="More time" aria-label="More time" on:pointerdown={() => hold(() => currentTimer.plus())} on:click={() => currentTimer.plus()}><PlusIcon /></button>
  <button class="key" title="Start over" aria-label="Start over" on:click={() => currentTimer.reset()}><RotateIcon /></button>
</div>

<style>
  div {
    --key: transparent;
    display: flex;
    align-items: center;
  }
  .run {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 2.25rem;
    padding: 0 0.7rem;
    border-radius: 9px;
    background: var(--panel);
  }
  .run[aria-pressed="true"] {
    background: var(--green);
  }
  .run :global(.lucide) {
    width: 1rem;
  }
  b {
    font-variant-numeric: tabular-nums;
  }
  .key {
    min-width: 2.1rem;
    height: 2.25rem;
  }
  .key :global(.lucide) {
    width: 1.05rem;
  }
</style>
