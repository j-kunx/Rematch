<script>
  // Somebody with their character. For the host it is a button with the same options as in the lobby.
  import Face from "./Face.svelte";
  import { api } from "$lib/js/api";

  export let player;
  export let size = "2.5rem";
  export let note = "";

  let dialog;
  $: options = $api.isHost && player.id !== $api.player.id;

  function choose() {
    if (dialog.returnValue === "host") api.game?.makeHost(player.id);
    if (dialog.returnValue === "kick") api.game?.kick(player.id);
  }
  function open() {
    dialog.returnValue = "";
    dialog.showModal();
  }
</script>

<svelte:element
  this={options ? "button" : "span"}
  type={options ? "button" : undefined}
  role={options ? "button" : undefined}
  class="person"
  class:gone={!player.online}
  title={options ? `Options for ${player.name}` : undefined}
  on:click={options ? open : undefined}
>
  <Face avatar={player.avatar} {size} />
  <span class="text">
    <span class="who">{player.name}</span>
    {#if note}<small>{note}</small>{/if}
  </span>
</svelte:element>

{#if options}
  <dialog bind:this={dialog} on:close={choose} aria-label={`Options for ${player.name}`}>
    <form method="dialog">
      <h2>{player.name}</h2>
      <button class="btn" value="host">Make host</button>
      <button class="btn go" value="kick">Remove from room</button>
      <button class="link" value="">Cancel</button>
    </form>
  </dialog>
{/if}

<style>
  .person {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    min-width: 0;
    text-align: left;
  }
  button.person:hover .who {
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }
  .gone {
    opacity: 0.5;
  }
  .text {
    min-width: 0;
    line-height: 1.25;
  }
  .who {
    display: block;
    overflow: hidden;
    font-weight: 650;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  small {
    display: block;
    color: var(--soft);
    font-size: 0.9rem;
  }
</style>
