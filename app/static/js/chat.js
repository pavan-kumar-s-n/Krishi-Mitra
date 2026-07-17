/* ==========================================================================
   Krishi Mitra — Chat Application with Image, Voice & Chat History
   ========================================================================== */

(function($) {
    'use strict';

    var WELCOME = '<div class="welcome">'
        + '<div class="welcome-icon"><i class="bi bi-flower2"></i></div>'
        + '<h3>Krishi Mitra</h3>'
        + '<p>Your AI agriculture assistant. Ask anything about crops, pests, soil, or share a photo for diagnosis.</p>'
        + '<div class="chips">'
        + '<span class="chip" data-text="What is the best time to plant wheat in India?"><i class="bi bi-calendar3"></i> Wheat planting season</span>'
        + '<span class="chip" data-text="How to control pest attack on tomato plants?"><i class="bi bi-bug"></i> Tomato pest control</span>'
        + '<span class="chip" data-text="What fertilizer is good for paddy rice?"><i class="bi bi-droplet"></i> Paddy fertilizer</span>'
        + '<span class="chip" data-text="Tell me about PM-KISAN scheme eligibility"><i class="bi bi-card-list"></i> PM-KISAN scheme</span>'
        + '</div></div>';

    var mediaRecorder = null, audioChunks = [], isRecording = false, isProcessing = false;
    var selectedImage = null;
    var currentChatId = null;

    var $messages = $('#chatMessages'), $form = $('#chatForm'), $input = $('#userInput');
    var $sendBtn = $('#sendBtn'), $voiceBtn = $('#voiceBtn'), $typing = $('#typingIndicator');
    var $audio = $('#audioPlayer'), $clearBtn = $('#clearBtn'), $themeBtn = $('#themeToggle');
    var $themeIcon = $('#themeIcon'), $themeLabel = $('#themeLabel');
    var $imageBtn = $('#imageBtn'), $imageInput = $('#imageInput');
    var $preview = $('#imagePreview'), $previewImg = $('#previewImg'), $removeImg = $('#removeImage');
    var $historyList = $('#historyList'), $chatHistory = $('#chatHistory'), $newChatBtn = $('#newChatBtn');
    var $topbarTitle = $('#topbarTitle');
    var $sidebar = $('#sidebar'), $sidebarOpen = $('#sidebarOpen'), $sidebarClose = $('#sidebarClose'), $sidebarScrim = $('#sidebarScrim');

    // ── Init ──
    $(document).ready(function() {
        initTheme(); showWelcome(); updateTopbarTitle('New chat');
        loadChats();

        $form.on('submit', handleSend);
        $input.on('keydown', function(e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $form.trigger('submit'); } });
        $voiceBtn.on('click', toggleRecording);
        $clearBtn.on('click', clearConversation);
        $themeBtn.on('click', toggleTheme);
        $imageBtn.on('click', function() { $imageInput.trigger('click'); });
        $imageInput.on('change', handleImageSelect);
        $removeImg.on('click', clearImage);
        $messages.on('click', '.chip', function() { var t = $(this).data('text'); if (t) { $input.val(t); $form.trigger('submit'); } });

        $newChatBtn.on('click', startNewChat);
        $historyList.on('click', '.history-item', function() { openChat($(this).data('id')); });
        $historyList.on('click', '.history-delete', function(e) { e.stopPropagation(); deleteChat($(this).closest('.history-item').data('id')); });

        $sidebarOpen.on('click', openSidebar);
        $sidebarClose.on('click', closeSidebar);
        $sidebarScrim.on('click', closeSidebar);

        $input.trigger('focus');
    });

    // ── Theme ──
    function initTheme() {
        if (localStorage.getItem('agri-bot-theme') === 'dark') {
            document.documentElement.setAttribute('data-theme', 'dark');
            $themeIcon.removeClass('bi-moon-stars-fill').addClass('bi-sun-fill');
            $themeLabel.text('Light mode');
        }
    }
    function toggleTheme() {
        var dark = document.documentElement.getAttribute('data-theme') === 'dark';
        document.documentElement[dark ? 'removeAttribute' : 'setAttribute']('data-theme', 'dark');
        localStorage.setItem('agri-bot-theme', dark ? 'light' : 'dark');
        $themeIcon.toggleClass('bi-moon-stars-fill bi-sun-fill');
        $themeLabel.text(dark ? 'Dark mode' : 'Light mode');
    }

    // ── Sidebar (mobile) ──
    function openSidebar() { $sidebar.addClass('open'); $sidebarScrim.addClass('visible'); }
    function closeSidebar() { $sidebar.removeClass('open'); $sidebarScrim.removeClass('visible'); }

    // ── Helpers ──
    function showWelcome() { $messages.html(WELCOME); }
    function updateTopbarTitle(t) { $topbarTitle.text(t || 'New chat'); }
    function scrollBottom() { $messages.stop().animate({ scrollTop: $messages[0].scrollHeight }, 250); }
    function getTime() { return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }
    function showTyping() { $typing.addClass('visible'); scrollBottom(); }
    function hideTyping() { $typing.removeClass('visible'); }
    function esc(t) { var d = document.createElement('div'); d.textContent = t; return d.innerHTML; }

    // ── Chat History (sidebar) ──
    function loadChats() {
        $.get('/chats').done(function(r) {
            renderHistoryList(r.chats || []);
        });
    }

    function renderHistoryList(chats) {
        $historyList.empty();
        $chatHistory.toggleClass('empty', chats.length === 0);
        chats.forEach(function(chat) {
            var active = chat.id === currentChatId ? ' active' : '';
            var $item = $('<div class="history-item' + active + '" data-id="' + esc(chat.id) + '">'
                + '<i class="bi bi-chat-left-text"></i>'
                + '<span class="history-title">' + esc(chat.title || 'New chat') + '</span>'
                + '<button class="history-delete" title="Delete chat"><i class="bi bi-trash3"></i></button>'
                + '</div>');
            $historyList.append($item);
        });
    }

    function markActiveInSidebar(chatId) {
        $historyList.find('.history-item').removeClass('active');
        $historyList.find('.history-item[data-id="' + chatId + '"]').addClass('active');
    }

    function startNewChat() {
        currentChatId = null;
        showWelcome();
        updateTopbarTitle('New chat');
        $historyList.find('.history-item').removeClass('active');
        clearImage();
        closeSidebar();
        $input.trigger('focus');
    }

    function openChat(chatId) {
        if (!chatId || chatId === currentChatId) { closeSidebar(); return; }
        $.get('/chats/' + encodeURIComponent(chatId)).done(function(r) {
            currentChatId = chatId;
            renderChatMessages(r.messages || []);
            var title = $historyList.find('.history-item[data-id="' + chatId + '"] .history-title').text();
            updateTopbarTitle(title);
            markActiveInSidebar(chatId);
            closeSidebar();
        }).fail(function() {
            showToast('Could not load that conversation.');
        });
    }

    function deleteChat(chatId) {
        if (!chatId) return;
        if (!confirm('Delete this conversation?')) return;
        $.ajax({ url: '/chats/' + encodeURIComponent(chatId), type: 'DELETE' }).done(function() {
            $historyList.find('.history-item[data-id="' + chatId + '"]').remove();
            $chatHistory.toggleClass('empty', $historyList.find('.history-item').length === 0);
            if (chatId === currentChatId) startNewChat();
        });
    }

    function renderChatMessages(msgs) {
        if (!msgs.length) { showWelcome(); return; }
        $messages.empty();
        msgs.forEach(function(m) {
            var text = m.content || '';
            var isUser = m.role === 'user';
            if (isUser && text.indexOf('[Image] ') === 0) text = text.slice(8);
            addMessage(text, isUser ? 'user' : 'bot', null, null, false);
        });
        scrollBottom();
    }

    // ── Image Handling ──
    function handleImageSelect(e) {
        var file = e.target.files[0];
        if (!file) return;
        if (file.size > 4 * 1024 * 1024) { showToast('Image too large. Max 4MB allowed.'); return; }
        if (!file.type.startsWith('image/')) { showToast('Please select an image file.'); return; }
        selectedImage = file;
        var reader = new FileReader();
        reader.onload = function(ev) {
            $previewImg.attr('src', ev.target.result);
            $preview.addClass('active');
        };
        reader.readAsDataURL(file);
        $imageBtn.addClass('active');
    }

    function clearImage() {
        selectedImage = null;
        $imageInput.val('');
        $preview.removeClass('active');
        $previewImg.attr('src', '');
        $imageBtn.removeClass('active');
    }

    // ── Messages ──
    function addMessage(text, type, cache, imageUrl, animate) {
        var isUser = type === 'user';
        var icon = isUser ? 'bi-person-fill' : 'bi-flower2';
        var imgTag = imageUrl ? '<img class="msg-img" src="' + imageUrl + '" alt="Shared image">' : '';

        if (isUser && $messages.find('.welcome').length) $messages.find('.welcome').remove();

        var cacheTag = '';
        if (cache && cache.cached_tokens > 0) {
            cacheTag = '<span class="cache-tag"><i class="bi bi-lightning-fill"></i>' + cache.hit_rate + '% cached</span>';
        }

        var html = '<div class="msg ' + type + '">'
            + '<div class="msg-av"><i class="bi ' + icon + '"></i></div>'
            + '<div class="bubble">'
            + imgTag
            + '<div>' + esc(text).replace(/\n/g, '<br>') + '</div>'
            + '<div class="msg-meta"><span>' + getTime() + '</span>' + cacheTag + '</div>'
            + '</div></div>';

        $messages.append(html);
        scrollBottom();
    }

    // ── Send Text or Image ──
    function handleSend(e) {
        e.preventDefault();
        var text = $input.val().trim();
        var hasImage = selectedImage !== null;

        if (!text && !hasImage) return;
        if (isProcessing) return;
        if (!text && hasImage) text = 'What do you see in this image? Please analyze from an agricultural perspective.';

        isProcessing = true;
        $input.val('');
        $sendBtn.prop('disabled', true);
        $voiceBtn.prop('disabled', true);
        $imageBtn.prop('disabled', true);

        var wasNewChat = currentChatId === null;
        if (wasNewChat) updateTopbarTitle(text.length > 48 ? text.slice(0, 48) + '…' : text);

        // Save reference before clearing preview
        var imageToSend = selectedImage;
        var imgPreviewUrl = imageToSend ? $previewImg.attr('src') : null;
        addMessage(text, 'user', null, imgPreviewUrl);
        clearImage();
        showTyping();

        function handleResponse(r) {
            hideTyping();
            if (r.chat_id) currentChatId = r.chat_id;
            if (r.text) { addMessage(r.text, 'bot', r.cache); playVoice(r.voice); }
            loadChats();
            if (currentChatId) setTimeout(function() { markActiveInSidebar(currentChatId); }, 0);
        }

        if (hasImage) {
            var fd = new FormData();
            fd.append('image', imageToSend, imageToSend.name || 'image.jpg');
            fd.append('text', text);
            if (currentChatId) fd.append('chat_id', currentChatId);

            $.ajax({ url: '/chat', type: 'POST', data: fd, contentType: false, processData: false, timeout: 60000 })
            .done(handleResponse)
            .fail(function(x) { hideTyping(); addMessage(getError(x), 'bot'); })
            .always(done);
        } else {
            var payload = { text: text };
            if (currentChatId) payload.chat_id = currentChatId;
            $.ajax({ url: '/chat', type: 'POST', data: payload, timeout: 60000 })
            .done(handleResponse)
            .fail(function(x) { hideTyping(); addMessage(getError(x), 'bot'); })
            .always(done);
        }

        function done() {
            isProcessing = false;
            $sendBtn.prop('disabled', false);
            $voiceBtn.prop('disabled', false);
            $imageBtn.prop('disabled', false);
            $input.trigger('focus');
        }
    }

    function playVoice(src) {
        if (!src) return;
        $audio.attr('src', src);
        $audio[0].play().catch(function() {});
    }

    function getError(xhr) {
        if (xhr.status === 400 && xhr.responseJSON) return xhr.responseJSON.error || 'Bad request.';
        if (xhr.status === 429) return 'Too many requests. Please wait.';
        if (xhr.statusText === 'timeout') return 'Request timed out. Try again.';
        return 'Something went wrong. Please try again.';
    }

    // ── Voice Recording ──
    function toggleRecording() { isRecording ? stopRecording() : startRecording(); }

    function pickMimeType() {
        // Not every browser supports the same codecs (notably Safari/iOS
        // has no 'audio/webm' at all) — probe a list and fall back in order.
        var candidates = [
            'audio/webm;codecs=opus',
            'audio/webm',
            'audio/mp4',
            'audio/ogg;codecs=opus',
        ];
        for (var i = 0; i < candidates.length; i++) {
            if (window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(candidates[i])) {
                return candidates[i];
            }
        }
        return ''; // let the browser pick its own default as a last resort
    }

    async function startRecording() {
        if (!window.isSecureContext) {
            showToast('Mic needs HTTPS or localhost to work.');
            console.error('Krishi Mitra: getUserMedia requires a secure context (HTTPS or localhost).');
            return;
        }
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            showToast('Voice not supported in this browser.');
            return;
        }
        if (!window.MediaRecorder) {
            showToast('Recording not supported in this browser.');
            return;
        }

        try {
            var stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            audioChunks = [];
            var mimeType = pickMimeType();
            mediaRecorder = mimeType ? new MediaRecorder(stream, { mimeType: mimeType }) : new MediaRecorder(stream);

            mediaRecorder.ondataavailable = function(e) { if (e.data.size > 0) audioChunks.push(e.data); };
            mediaRecorder.onstop = function() {
                if (!audioChunks.length) {
                    showToast('No audio captured — try again.');
                    stream.getTracks().forEach(function(t) { t.stop(); });
                    return;
                }
                var blob = new Blob(audioChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
                sendAudio(blob);
                stream.getTracks().forEach(function(t) { t.stop(); });
            };
            mediaRecorder.onerror = function(e) {
                console.error('Krishi Mitra: MediaRecorder error', e.error || e);
                showToast('Recording error: ' + ((e.error && e.error.name) || 'unknown'));
                stream.getTracks().forEach(function(t) { t.stop(); });
                isRecording = false;
                $voiceBtn.removeClass('recording');
            };

            mediaRecorder.start(250);
            isRecording = true;
            $voiceBtn.addClass('recording');
            showToast('Recording...');
        } catch (err) {
            console.error('Krishi Mitra: getUserMedia failed', err);
            if (err && err.name === 'NotAllowedError') {
                showToast('Mic access denied — check browser permissions.');
            } else if (err && err.name === 'NotFoundError') {
                showToast('No microphone found.');
            } else {
                showToast('Could not access mic: ' + ((err && err.name) || 'unknown error'));
            }
        }
    }

    function stopRecording() { if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop(); isRecording = false; $voiceBtn.removeClass('recording'); }

    function extFromMimeType(mimeType) {
        if (!mimeType) return 'webm';
        if (mimeType.indexOf('mp4') !== -1) return 'm4a';
        if (mimeType.indexOf('ogg') !== -1) return 'ogg';
        if (mimeType.indexOf('wav') !== -1) return 'wav';
        return 'webm';
    }

    function sendAudio(blob) {
        if (isProcessing) return;
        isProcessing = true; $sendBtn.prop('disabled', true); $voiceBtn.prop('disabled', true); showTyping();
        var fd = new FormData(); fd.append('audio', blob, 'recording.' + extFromMimeType(blob.type));
        if (currentChatId) fd.append('chat_id', currentChatId);
        $.ajax({ url: '/chat', type: 'POST', data: fd, contentType: false, processData: false, timeout: 30000 })
        .done(function(r) {
            hideTyping();
            if (r.chat_id) currentChatId = r.chat_id;
            if (r.transcription) addMessage(r.transcription, 'user');
            if (r.text) { addMessage(r.text, 'bot', r.cache); playVoice(r.voice); }
            loadChats();
            if (currentChatId) setTimeout(function() { markActiveInSidebar(currentChatId); }, 0);
        })
        .fail(function(x) { hideTyping(); addMessage('Could not process audio.', 'bot'); })
        .always(function() { isProcessing = false; $sendBtn.prop('disabled', false); $voiceBtn.prop('disabled', false); $input.trigger('focus'); });
    }

    // ── Clear ──
    function clearConversation() {
        if (!currentChatId || !$messages.find('.msg').length) return;
        if (!confirm('Clear this conversation?')) return;
        $.post('/chat/clear', { chat_id: currentChatId }, function() {
            showWelcome();
            $audio.attr('src', '');
            $input.trigger('focus');
        });
    }

    // ── Toast ──
    function showToast(msg) {
        $('.toast-msg').remove();
        var t = $('<div class="toast-msg"><i class="bi bi-info-circle me-1" style="color:var(--accent)"></i>' + esc(msg) + '</div>');
        $('body').append(t); t.fadeIn(200);
        setTimeout(function() { t.fadeOut(200, function() { $(this).remove(); }); }, 3000);
    }

})(jQuery);
