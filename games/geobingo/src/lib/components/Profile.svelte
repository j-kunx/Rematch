<script>
  import { api } from "$lib/js/api";
  import { UserMinusIcon, ZapIcon } from "$lib/icons";

  export let player;
  export let small = false;
  let kickModal = false;
  let playerToHost = false;

  $: playerIsHost = api.getHost(player.id);
  let playerToKick;
</script>

{#if player}
  {#if $api.isHost && !playerIsHost}
    <div class="modal {kickModal ? 'modal-open' : ''}">
      <div class="modal-box">
        <p>
          You want to kick {playerToKick?.name}? (BE CAREFUL)
        </p>
        <div class="modal-action">
          <label
            for="my-modal-5"
            on:click={() => {
              if (playerToKick) {
                api.game.kick(playerToKick.id);
              }
              // TODO: check if neccessary
              // $client.unsync = false;

              kickModal = false;
              playerToKick = undefined;
            }}
            class="btn btn-primary">kick</label
          >
          <label
            for="my-modal-5"
            class="btn"
            on:click={() => {
              kickModal = false;
            }}>Close</label
          >
        </div>
      </div>
    </div>
  {/if}
  {#if $api.isHost && !playerIsHost}
    <div class="modal {playerToHost ? 'modal-open' : ''}">
      <div class="modal-box">
        <p>
          You want to make {playerToHost.name} host? (BE CAREFUL)
        </p>
        <div class="modal-action">
          <label
            for="my-modal-5"
            on:click={() => {
              api.game.makeHost(playerToHost.id);
              //TODO: fix this
              // $client.unsync = false;
              playerToHost = false;
            }}
            class="btn btn-primary">make host</label
          >
          <label
            for="my-modal-5"
            class="btn"
            on:click={() => {
              playerToHost = false;
            }}>Close</label
          >
        </div>
      </div>
    </div>
  {/if}
  <div class="flex items-center flex-wrap space-y-2">
    <div
      class={`avatar ${player.online ? "online" : "offline"} placeholder mr-1`}
    >
        <div
          class={`bg-neutral-focus text-neutral-content rounded-full ${
            small ? "w-6 h-6" : "w-12 h-12"
          }`}
        >
          <span class="text uppercase">{player.name.substring(0, 2)}</span>
        </div>
    </div>
    <span class={` ${small ? "font-thin" : ""}  mr-1`}>{player.name}</span>
    {#if $api.game}
      {#if playerIsHost}
        <div class="badge badge-primary mr-1">host</div>
      {/if}
    {/if}

    {#if $api.player.id === player.id}
      <div class="badge badge-secondary mr-1">me</div>
    {/if}
    {#if $api.isHost && !playerIsHost}
      <div
        class="tooltip"
        data-tip="kick this player (he will not be able to rejoin this lobby)"
      >
        <button
          class="btn btn-xs btn-outline mr-1"
          on:click={() => {
            if (!playerIsHost) {
              playerToKick = player;
              kickModal = !kickModal;
            }
          }}
        >
          <UserMinusIcon size="1em" />
        </button>
      </div>

      <div class="tooltip" data-tip="makes this player host">
        <button
          class="btn btn-xs btn-outline"
          on:click={() => {
            if (!playerIsHost) {
              playerToHost = player;
            }
          }}
        >
          <ZapIcon size="1em" />
        </button>
      </div>
    {/if}
  </div>
{:else}
  player not found
{/if}
