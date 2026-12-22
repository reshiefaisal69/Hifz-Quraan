<script setup lang="ts">
import AppHeader from "~/components/AppHeader.vue";
import SettingsDrawer from "~/components/SettingsDrawer.vue";
import PlayerDock from "~/components/PlayerDock.vue";
import MemoriseSheet from "~/components/MemoriseSheet.vue";
import { useUi } from "~/composables/useUi";

const { toast } = useUi();
</script>

<template>
  <div>
    <a class="skip-link" href="#main">Skip to content</a>
    <AppHeader />
    <main id="main" class="main container">
      <slot />
    </main>
    <footer class="footer">
      <div class="container">
        <p>
          Quran text, translations, tafsir and most recitations are from the
          <a href="https://quran.foundation" rel="noopener noreferrer" target="_blank">Quran Foundation</a>; some recitations are from
          <a href="https://alquran.cloud" rel="noopener noreferrer" target="_blank">Islamic Network</a>. Reciters are named in the player.
          See <NuxtLink to="/about">About</NuxtLink> for full credits.
        </p>
        <p>Hifz Quraan keeps your settings, bookmarks, reading place and downloads on this device only.</p>
      </div>
    </footer>
    <ClientOnly>
      <PlayerDock />
      <SettingsDrawer />
      <MemoriseSheet />
      <Transition name="toast"><div v-if="toast" class="toast" role="status">{{ toast }}</div></Transition>
    </ClientOnly>
  </div>
</template>
