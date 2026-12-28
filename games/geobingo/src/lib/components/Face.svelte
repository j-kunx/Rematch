<script>
  import { bust } from "$site/character.js";

  export let avatar;
  export let size = "2.5rem";

  /** Redraws only when the character changes, not with every message from the server. */
  function draw(node, avatar) {
    let shown;
    const update = (next) => {
      if (shown === String(next)) return;
      shown = String(next);
      node.replaceChildren(bust(next));
    };
    update(avatar);
    return { update };
  }
</script>

<span style:width={size} use:draw={avatar}></span>

<style>
  span {
    display: block;
    flex: none;
  }
</style>
