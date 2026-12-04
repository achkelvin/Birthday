/* =========================================================
   Example data for the birthday card. Safe to commit.

   To personalise the card:
     1. Copy this file to data.js (same folder).
     2. Edit data.js. It is git-ignored, so names, the letter
        and photo paths never end up in the repository.
   index.html loads this file first and data.js after it,
   so data.js wins whenever it exists.

   Tips:
   - Keep each piece of text in quotes, and end every line in a list with a comma.
   - To use an apostrophe inside 'single quotes', write it as \' or switch to "double quotes".
   ========================================================= */
window.BIRTHDAY_DATA = {
  person: {
    name: "Mavis “Nickname” Dracula", // shown as "dear …" under the title
    firstName: "Mavis", // used on the gift, the letter and a few messages
    age: 118, // the title ("21st") and the number candles
    photo: "photo.jpg", // the polaroid in the letter; put the file next to index.html
    photoCaption: "Mavis, one hundred and eighteen ♥",
  },

  darkModeName: "Spooky mode", // the moon button's label and toast

  // The hidden letter, unlocked by blowing out the candles. One line per paragraph.
  letter: {
    paragraphs: [
      "Happy birthday! Write your first paragraph here.",
      "A second paragraph: a memory, an inside joke, a hope for the year ahead.",
      "A last line to close it off warmly.",
    ],
    signOff: "With love,",
    from: "Jonathan", // your name. Leave empty to sign with a heart only.
  },

  // A song section: paste a Spotify link (Share → Copy link), or just the track ID.
  // Album, playlist and episode links work too. Leave empty ('') to hide the section.
  song: {
    spotify: "",
    title: "Your song",
    note: "The one that always reminds me of you ♥",
  },

  // "A glimpse of moments": photos in a folder named photos/ next to index.html.
  // Add or remove lines freely. Missing files are skipped; with none at all the Moments button stays hidden.
  // Leave a caption empty ('') and one from captionFallbacks is used.
  moments: [
    { src: "photos/1.jpg", caption: "" },
    { src: "photos/2.jpg", caption: "" },
    { src: "photos/3.jpg", caption: "" },
  ],
  captionFallbacks: [
    "core memory ♥",
    "look at you!",
    "iconic",
    "this one ✨",
    "never forget",
    "a very good day",
    "main character",
    "my favourite",
  ],

  // The flip card under the cake shows these in a random order
  wishes: [
    "May your cake be tall and your to-do list short.",
    "Another lap around the sun. Nicely done.",
    "Calories don't count today. That's the rule.",
    "You're not older, you're a limited edition.",
    "Wishing you a year of small joys and big laughs.",
    "May every traffic light turn green for you today.",
    "Here's to naps, snacks and good company.",
    "May your wifi be fast and your worries slow.",
    "Today the universe owes you one. Wish wisely.",
    "More cake, more confetti, more you.",
    "May this year surprise you, only in the good ways.",
    "May your coffee be strong and your Monday far away.",
  ],

  // What the dachshund "says" when tapped
  dog: {
    lines: [
      "Boop! 🐾",
      "Who's a good long pup?",
      "Happy birthday from the hot dog 🌭",
    ],
    darkLine: "Count Dachshula says happy birthday 🦇", // used in dark mode
  },
};
