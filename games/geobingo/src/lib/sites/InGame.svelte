<script>
  import BackToMap from "$lib/components/BackToMap.svelte";
  import Map, { map } from "$lib/components/Map.svelte";
  import MapButtons from "$lib/components/MapButtons.svelte";
  import Progress from "$lib/components/Progress.svelte";
  import Toast from "$lib/components/Toast.svelte";
  import WordTicket from "$lib/components/WordTicket.svelte";
  import { mount, onMount } from "svelte";

  import { api } from "$lib/js/api";

  let fullscreenButton = false;
  function fullscreen() {
    try {
      document.getElementById("full").requestFullscreen();
      document.getElementById("full").style.height = window.innerHeight + "px";
    } catch (e) {
      console.log(e);
    }
  }

  let click = localStorage.getItem("click");
  let hidePlayers = localStorage.getItem("hide");
  let mapOptions = {
    center: { lat: 0, lng: 0 },
    zoom: 2,
    disableDefaultUI: true,
    zoomControl: false,
  };

  if ($api.game.currentPhase.onlyOfficialCoverage) {
    mapOptions["streetViewControl"] = false;
  } else {
    mapOptions["streetViewControl"] = true;
  }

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
      if (click || $api.game.currentPhase.onlyOfficialCoverage) {
        const infowindow = new google.maps.InfoWindow({
          content: "Press space to look around here",
          headerDisabled: true,
        });
        let marker = new google.maps.Marker({});
        infowindow.open({
          anchor: marker,
          map: $map.map,
          shouldFocus: true,
        });

        google.maps.event.addListener($map.map, "click", function (event) {
          $map.svs
            .getPanorama(
              $api.game.currentPhase.onlyOfficialCoverage
                ? {
                    location: event.latLng,
                    radius: 1000,
                    source: google.maps.StreetViewSource.OUTDOOR,
                    preference: google.maps.StreetViewPreference.NEAREST,
                  }
                : {
                    location: event.latLng,
                    radius: 1000,
                    preference: google.maps.StreetViewPreference.NEAREST,
                  }
            )
            .then((p) => {
              console.log(p);
              $map.pano = p.data.location.pano;

              marker.setPosition(p.data.location.latLng);
              marker.setMap($map.map);
            })
            .catch((e) => console.log(e));
        });
      }

      let BackToMapElement = document.createElement("div");
      let MapButtonsElement = document.createElement("div");

      mount(MapButtons, {
        target: MapButtonsElement,
        props: {
          onlyOfficialCoverage: $api.game.currentPhase.onlyOfficialCoverage,
        },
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
