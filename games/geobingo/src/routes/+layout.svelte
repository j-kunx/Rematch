<script>
  import "../app.css";
  import "leaflet/dist/leaflet.css";

  if (!import.meta.env.DEV) console.log = () => {};
</script>

<slot />
