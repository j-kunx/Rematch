<script>
  import BackToMap from "$lib/components/BackToMap.svelte";
  import Map, { map } from "$lib/components/Map.svelte";
  import MapButtons from "$lib/components/MapButtons.svelte";
  import Progress from "$lib/components/Progress.svelte";
  import Toast from "$lib/components/Toast.svelte";
  import WordTicket from "$lib/components/WordTicket.svelte";
  import { mount, onMount } from "svelte";

  import { api } from "$lib/js/api";
  import { exclude } from "$lib/js/excluded";

  let fullscreenButton = false;
  function fullscreen() {
    try {
      document.getElementById("full").requestFullscreen();
      document.getElementById("full").style.height = window.innerHeight + "px";
    } catch (e) {
      console.log(e);
    }
  }

  let hidePlayers = localStorage.getItem("hide");
  let mapOptions = {
    center: { lat: 0, lng: 0 },
    zoom: 2,
    disableDefaultUI: true,
    zoomControl: false,
    streetViewControl: true,
    // The game runs in a frame, where Google Maps otherwise only zooms with Ctrl held.
    gestureHandling: "greedy",
  };

  onMount(() => {
    $map.wait.then(() => {
      mapOptions["streetViewControlOptions"] = {
        position: google.maps.ControlPosition.RIGHT_BOTTOM,
      };
      $map.map.get("streetView").setOptions({
        disableDefaultUI: true,
        enableCloseButton: false,
        motionTracking: false,
        panControl: true,
        zoomControl: false,
        clickToGo: true,
      });

      if ($api.game.currentPhase.restriction !== null) {
        let country = $api.game.currentPhase.restriction.val;
        // let countryBounds = $api.bounds[country];
        // console.log(countryBounds);
        // FIXME: SET CENTER TO region
        // $map.map.setOptions({
        // 	restriction: { latLngBounds: countryBounds, strictBounds: false }
        // });
      }
      const { excluded } = $api.game.currentPhase;
      if (excluded.length) {
        // The server refuses photos from there in any case.
        exclude($map.map, $map.sv, excluded).catch((e) => console.error("Could not load the excluded countries", e));
      }

      let BackToMapElement = document.createElement("div");
      let MapButtonsElement = document.createElement("div");

      mount(MapButtons, {
        target: MapButtonsElement,
        props: {},
      });
      mount(BackToMap, {
        target: BackToMapElement,
        props: {},
      });
      let streetView = $map.sv;

      streetView.controls[google.maps.ControlPosition.BOTTOM_CENTER].push(
        BackToMapElement
      );

      $map.map.controls[google.maps.ControlPosition.BOTTOM_CENTER].push(
        MapButtonsElement
      );
      $map.map.setOptions(mapOptions);
      if (navigator?.userAgentData?.mobile && document.fullscreenEnabled) {
        fullscreenButton = true;

        fullscreen();
      }
    });
  });
</script>

<div id="full">
  <Map {mapOptions} />
  {#if !hidePlayers}
    <Progress />
  {/if}
  <WordTicket onFullscreen={fullscreenButton ? fullscreen : undefined} />
  <!-- inside #full, so it is also visible in fullscreen -->
  <Toast />
</div>

<style>
  #full {
    position: relative;
    height: 100dvh;
    overflow: hidden;
  }
</style>
