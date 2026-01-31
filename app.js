(function(){
  function $(id){return document.getElementById(id)}
  var video = $('video');
  var message = $('message');
  var m3uUrlInput = $('m3uurl');
  var loadM3uBtn = $('loadm3u');
  var playlistDiv = $('playlist');
  var playlist = [];
  var currentIndex = -1;

  function showMessage(txt){ message.textContent = txt || ''; }

  function renderPlaylist(){
    playlistDiv.innerHTML = '<h3>Playlist (' + playlist.length + ')</h3>';
    playlist.forEach(function(item, idx){
      var div = document.createElement('div');
      div.className = 'playlist-item' + (idx === currentIndex ? ' active' : '');
      div.textContent = (idx+1) + '. ' + (item.name || item.url);
      div.tabIndex = 0;
      div.addEventListener('click',function(){ playItem(idx); });
      div.addEventListener('keydown',function(e){
        if(e.keyCode === 13 || e.keyCode === 32){ e.preventDefault(); playItem(idx); }
      });
      playlistDiv.appendChild(div);
    });
  }

  function playItem(idx){
    if(idx>=0 && idx<playlist.length){
      currentIndex = idx;
      var item = playlist[idx];
      playUrl(item.url);
      renderPlaylist();
    }
  }

  function getQueryParam(name){
    var s = location.search.replace('?','');
    var parts = s.split('&');
    for(var i=0;i<parts.length;i++){
      var kv = parts[i].split('=');
      if(decodeURIComponent(kv[0])===name) return decodeURIComponent(kv[1]||'');
    }
    return '';
  }

  function playUrl(url){
    if(!url){ showMessage('Please provide a URL'); return; }
    showMessage('Loading...');
    if(window.Hls && Hls.isSupported() && url.match(/\.m3u8$/i)){
      try{
        if(window._hls){
          try{ window._hls.destroy(); }catch(e){}
          window._hls = null;
        }
        var hls = new Hls();
        window._hls = hls;
        hls.attachMedia(video);
        hls.on(Hls.Events.MEDIA_ATTACHED,function(){
          hls.loadSource(url);
          hls.on(Hls.Events.MANIFEST_PARSED,function(){
            showMessage('');
            video.play();
          });
        });
        hls.on(Hls.Events.ERROR,function(event,data){
          showMessage('HLS error: ' + (data && data.type) );
        });
      }catch(err){
        showMessage('HLS init error');
      }
    }else{
      video.src = url;
      video.addEventListener('loadedmetadata',function(){ showMessage(''); video.play(); },{once:true});
      video.addEventListener('error',function(){ showMessage('Playback error'); },{once:true});
    }
  }

  function parseM3U(text){
    var lines = text.split('\n');
    var items = [];
    var name = '';
    for(var i=0;i<lines.length;i++){
      var line = lines[i].trim();
      if(line.startsWith('#EXTINF')){
        var match = line.match(/,(.*)$/);
        name = match && match[1] ? match[1] : '';
      }else if(line && !line.startsWith('#')){
        items.push({name:name,url:line});
        name = '';
      }
    }
    return items;
  }

  function saveM3U(text, url){
    try{
      if(text !== undefined && text !== null){
        localStorage.setItem('hlsplayer.m3uText', text);
      }
      if(url){
        localStorage.setItem('hlsplayer.m3uUrl', url);
      }
    }catch(e){ /* ignore storage errors */ }
  }

  function initFromStorage(){
    try{
      var savedUrl = localStorage.getItem('hlsplayer.m3uUrl');
      var savedText = localStorage.getItem('hlsplayer.m3uText');
      if(savedUrl){
        // try to refresh from URL first
        fetch(savedUrl).then(function(r){ return r.text(); }).then(function(text){
          try{
            playlist = parseM3U(text);
            currentIndex = -1;
            renderPlaylist();
            showMessage('Loaded ' + playlist.length + ' streams from saved URL');
            saveM3U(text, savedUrl);
            if(playlist.length > 0){ playItem(0); }
          }catch(e){
            // fall back to saved text below
            if(savedText){
              try{ playlist = parseM3U(savedText); currentIndex=-1; renderPlaylist(); showMessage('Loaded saved playlist'); if(playlist.length>0){ playItem(0); } }catch(err){}
            }
          }
        }).catch(function(){
          if(savedText){
            try{ playlist = parseM3U(savedText); currentIndex=-1; renderPlaylist(); showMessage('Loaded saved playlist'); if(playlist.length>0){ playItem(0); } }catch(err){}
          }
        });
      }else if(savedText){
        try{ playlist = parseM3U(savedText); currentIndex=-1; renderPlaylist(); showMessage('Loaded saved playlist'); if(playlist.length>0){ playItem(0); } }catch(e){}
      }
    }catch(e){ /* ignore */ }
  }

  loadM3uBtn.addEventListener('click',function(){
    var url = m3uUrlInput.value.trim();
    if(!url){ showMessage('Please enter a .m3u URL'); return; }
    showMessage('Fetching...');
    fetch(url)
      .then(function(r){ return r.text(); })
      .then(function(text){
        try{
          playlist = parseM3U(text);
          currentIndex = -1;
          renderPlaylist();
          showMessage('Loaded ' + playlist.length + ' streams from URL');
          try{ saveM3U(text, url); }catch(e){}
          m3uUrlInput.value = url;
          if(playlist.length > 0){ playItem(0); }
        }catch(err){
          showMessage('Error parsing M3U from URL');
        }
      })
      .catch(function(err){
        showMessage('Failed to fetch .m3u: ' + err.message);
      });
  });

  var qs = getQueryParam('src');
  // initialize saved playlist from localStorage (and try to refresh saved URL)
  try{ initFromStorage(); }catch(e){}
  if(qs){ playUrl(qs); }

  // Remote button / keyboard handling
  document.addEventListener('keydown',function(e){
    var focused = document.activeElement;
    var isInput = focused.tagName === 'INPUT' || focused.tagName === 'TEXTAREA';
    var isButton = focused.tagName === 'BUTTON';
    
    switch(e.keyCode || e.which){
      case 32: // Space - Play/Pause
      case 179: // MediaPlayPause
        if(!isInput){
          e.preventDefault();
          if(video.paused){ video.play(); }else{ video.pause(); }
        }
        break;
      case 38: // Up arrow - Previous stream (only if not in input)
        if(!isInput){
          e.preventDefault();
          if(playlist.length > 0){ playItem((currentIndex - 1 + playlist.length) % playlist.length); }
        }
        break;
      case 40: // Down arrow - Next stream (only if not in input)
        if(!isInput){
          e.preventDefault();
          if(playlist.length > 0){ playItem((currentIndex + 1) % playlist.length); }
        }
        break;
      case 37: // Left arrow - Seek back 10s (only if not in input)
        if(!isInput && !isButton){
          e.preventDefault();
          video.currentTime = Math.max(0, video.currentTime - 10);
        }
        break;
      case 39: // Right arrow - Seek forward 10s (only if not in input)
        if(!isInput && !isButton){
          e.preventDefault();
          video.currentTime = Math.min(video.duration, video.currentTime + 10);
        }
        break;
      case 13: // Enter - Play first stream
        if(!isInput){
          e.preventDefault();
          if(playlist.length > 0){ playItem(0); }
        }
        break;
      case 177: // MediaPreviousTrack
        e.preventDefault();
        if(playlist.length > 0){ playItem((currentIndex - 1 + playlist.length) % playlist.length); }
        break;
      case 176: // MediaNextTrack
        e.preventDefault();
        if(playlist.length > 0){ playItem((currentIndex + 1) % playlist.length); }
        break;
    }
  });
})();
