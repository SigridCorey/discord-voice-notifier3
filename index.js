const { Client, GatewayIntentBits } = require('discord.js');
const { joinVoiceChannel, createAudioPlayer, createAudioResource, AudioPlayerStatus } = require('@discordjs/voice');
const https = require('https');
const fs = require('fs');
const path = require('path');

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates]
});

client.on('ready', () => {
  console.log(`Bot logged in as ${client.user.tag}`);
});

client.on('voiceStateUpdate', async (oldState, newState) => {
  // Check if user joined a voice channel
  if (!oldState.channel && newState.channel && !newState.member.user.bot) {
    const username = newState.member.user.username;
    const message = `${username} se ha unido a la llamada`;
    
    try {
      // Get TTS audio from Google Translate
      const audioUrl = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(message)}&tl=es&client=tw-ob`;
      const audioPath = path.join('/tmp', `${Date.now()}.mp3`);
      
      // Download audio
      await downloadAudio(audioUrl, audioPath);
      
      // Join voice channel
      const connection = joinVoiceChannel({
        channelId: newState.channel.id,
        guildId: newState.guild.id,
        adapterCreator: newState.guild.voiceAdapterCreator
      });
      
      // Create and play audio
      const player = createAudioPlayer();
      const resource = createAudioResource(audioPath);
      
      player.play(resource);
      connection.subscribe(player);
      
      // Disconnect after audio finishes
      player.on(AudioPlayerStatus.Idle, () => {
        connection.destroy();
        fs.unlinkSync(audioPath);
      });
    } catch (error) {
      console.error('Error playing notification:', error);
    }
  }
});

function downloadAudio(url, filePath) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(filePath);
    https.get(url, (response) => {
      response.pipe(file);
      file.on('finish', () => {
        file.close();
        resolve();
      });
    }).on('error', (err) => {
      fs.unlink(filePath, () => {});
      reject(err);
    });
  });
}

client.login(process.env.DISCORD_TOKEN);
