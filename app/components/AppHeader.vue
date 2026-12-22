<script setup lang="ts">
import AppIcon from "./AppIcon.vue";
import BrandMark from "./BrandMark.vue";
import { useUi } from "~/composables/useUi";

const { openSettings } = useUi();
</script>

<template>
  <header class="header">
    <div class="container header-inner">
      <NuxtLink to="/" class="brand" aria-label="Hifz Quraan home">
        <BrandMark />
        <span>Hifz Quraan</span>
      </NuxtLink>
      <div class="header-spacer" />
      <NuxtLink to="/search" class="icon-btn" aria-label="Search"><AppIcon name="search" /></NuxtLink>
      <NuxtLink to="/downloads" class="icon-btn" aria-label="Downloads"><AppIcon name="download" /></NuxtLink>
      <NuxtLink to="/bookmarks" class="icon-btn" aria-label="Bookmarks"><AppIcon name="bookmark" /></NuxtLink>
      <button type="button" class="icon-btn" aria-label="Settings" @click="openSettings"><AppIcon name="settings" /></button>
    </div>
  </header>
</template>
