const COPY_ICON_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>';
const COPIED_ICON_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"></polyline></svg>';

function removeContextMenus() {
    document.querySelectorAll('.message-context-menu, .image-context-menu').forEach((menu) => menu.remove());
}

export function createContextMenu(e, className, items) {
    removeContextMenus();

    const menu = document.createElement('div');
    menu.className = className;
    menu.innerHTML = items.map(item => `<div class="context-menu-item" data-action="${item.action}">${item.label}</div>`).join('');
    menu.style.left = `${e.pageX}px`;
    menu.style.top = `${e.pageY}px`;
    document.body.appendChild(menu);

    items.forEach((item) => {
        menu.querySelector(`[data-action="${item.action}"]`).addEventListener('click', () => {
            item.onClick();
            menu.remove();
        });
    });

    setTimeout(() => {
        document.addEventListener('click', function closeMenu() {
            menu.remove();
            document.removeEventListener('click', closeMenu);
        });
    }, 0);
}

export function attachCopyButtons(container) {
    container.querySelectorAll('.code-pre').forEach((pre) => {
        const btn = document.createElement('button');
        btn.className = 'code-copy-btn';
        btn.innerHTML = COPY_ICON_SVG;
        btn.title = 'Copy code';
        btn.onclick = function() {
            const rawCode = pre.getAttribute('data-raw');
            const code = rawCode ? decodeURIComponent(rawCode) : pre.querySelector('code').textContent;
            navigator.clipboard.writeText(code).then(() => {
                this.innerHTML = COPIED_ICON_SVG;
                this.classList.add('copied');
                const btnEl = this;
                setTimeout(() => {
                    btnEl.innerHTML = COPY_ICON_SVG;
                    btnEl.classList.remove('copied');
                }, 2000);
            });
        };

        const wrapper = document.createElement('div');
        wrapper.className = 'code-block';
        pre.parentNode.insertBefore(wrapper, pre);
        wrapper.appendChild(btn);
        wrapper.appendChild(pre);
    });
}
