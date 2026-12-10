/**
 * 差异弹窗的勾选、筛选、定位与撤回交互。
 * 从 core.js 拆出；弹窗自身的比较控制器与菜单开关仍留在核心。
 */
import { extensionName } from '../../settings/defaults.js';
import { getAppContext } from '../../host/appContext.js';
import { refreshMessageDisplay } from '../../chat/display.js';
import { markHostChatDirtyFromIndex } from '../../integrations/tauriTavern.js';
import { queueIncrementalChatSave } from '../../chat/persistence.js';
import { diffRuntimeState, getCurrentDiffIndex } from '../state.js';
import { DIFF_SOURCE_SECTIONS, getVisibleDiffSections, sameVisibleSections } from '../sourceFilter.js';
import { injectDiffButtons } from '../view.js';
import {
    clearMessageDisplayText,
    commitCurrentMessageText,
    getMessageDiffBranchKey,
    syncCurrentSwipeExtra,
} from '../../chat/messageBranch.js';
import {
    getMessageDiffMeta,
    isMessageDiffReverted,
    setMessageDiffReverted,
    writeMessageDiffAiStage,
    writeMessageDiffProgram,
} from '../messageMeta.js';
import { collectDiffStats } from '../diffStats.js';
import { computeRevertedText } from '../revertMerge.js';
import { collectPickedDiffItems, computePickedRevert } from '../pickRevert.js';
import { DIFF_PICK_HINT } from '../diffCopy.js';

export function createDiffInteractions({
    getDiffMessageByIndex,
    syncDiffRelatedModeState,
    closeDiffActionsMenu,
    renderDiffModalContent,
    recleanseDiffMessageAtIndex,
}) {
    const { extension_settings, saveSettingsDebounced } = getAppContext();

    // 工具行数字走统一口径：程序/AI 看当前差异项，手改看当前正文相对插件产出的连续改动段。
    // 口径实现在 diff/diffStats.js，这里只回显。
    const syncDiffStats = (msg) => {
        const stats = collectDiffStats(msg, document.getElementById('blai-diff-modal-content'));
        $('#blai-diff-stat-program').text(String(stats.program));
        $('#blai-diff-stat-ai').text(String(stats.ai));
        $('#blai-diff-stat-manual').text(String(stats.manual));
    };


    const syncDiffPickConfirmState = (countOverride) => {
        // 传统计全表查询在几百条差异时每次勾选都要重扫；传入增量计数走缓存分支。
        const count = Number.isInteger(countOverride)
            ? countOverride
            : $('#blai-diff-modal-content .blai-diff-change-picked').length;
        $('#blai-diff-pick-confirm').prop('disabled', count === 0);
        $('#blai-diff-pick-hint').text(count > 0
            ? `已勾选 ${count} 个改写项`
            : '点击改写项勾选要撤回的内容');
    };


    // 改写项已由 assignDiffRevertItemIds 按 del/ins 配对编号。
    // 筛选发生在渲染阶段，正文里不会残留被筛掉的来源，所以这里直接按 DOM 顺序收集即可。
    const getVisibleRevertItems = () => {
        const content = document.getElementById('blai-diff-modal-content');
        if (!content) return [];
        const grouped = new Map();
        content.querySelectorAll('[data-blai-revert-item]').forEach((node) => {
            const id = node.getAttribute('data-blai-revert-item');
            if (!id) return;
            let group = grouped.get(id);
            if (!group) { group = []; grouped.set(id, group); }
            group.push(node);
        });
        return Array.from(grouped.values()).map(nodes => ({
            id: nodes[0].getAttribute('data-blai-revert-item'),
            nodes,
        }));
    };


    const syncDiffNavState = () => {
        const items = getVisibleRevertItems();
        const total = items.length;
        const raw = diffRuntimeState.diffNavIndex;
        const index = total === 0 ? -1 : Math.min(Math.max(raw, -1), total - 1);
        diffRuntimeState.diffNavIndex = index;
        $('#blai-diff-nav-count').text(`${index < 0 ? 0 : index + 1} / ${total}`);
        $('#blai-diff-nav-prev').prop('disabled', total === 0);
        $('#blai-diff-nav-next').prop('disabled', total === 0);
        return items;
    };


    const clearNavHighlight = () => {
        $('#blai-diff-modal-content .blai-diff-nav-current').removeClass('blai-diff-nav-current');
    };


    // 只回显面板与 chip 的选中态；正文由 renderDiffModalContent 按可见来源重渲染。
    // 一项都没选＝不筛选；关闭开关会清空选择。
    const syncDiffFilterControls = () => {
        const enabled = diffRuntimeState.diffFilterEnabled === true;
        const selected = diffRuntimeState.diffSelectedSources;
        const panel = document.getElementById('blai-diff-filter-panel');
        if (panel) panel.hidden = !enabled;
        $('#blai-diff-filter-toggle')
            .toggleClass('is-active', enabled)
            .attr('aria-pressed', enabled ? 'true' : 'false')
            .attr('aria-expanded', enabled ? 'true' : 'false');
        $('#blai-diff-filter-panel [data-blai-diff-filter-source]').each((_, chip) => {
            const active = selected.includes(chip.getAttribute('data-blai-diff-filter-source'));
            chip.classList.toggle('is-active', active);
            chip.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
    };

    // 筛选变化后重新比较：正文、逐条定位与撤回勾选都只基于选中的来源生成。
    // 单纯展开/收起面板不改变可见来源，不需要比较。
    const rerenderForFilter = (before) => {
        syncDiffFilterControls();
        if (sameVisibleSections(before, getVisibleDiffSections())) return;
        diffRuntimeState.diffNavIndex = -1;
        renderDiffModalContent(getCurrentDiffIndex());
    };

    const setDiffFilterEnabled = (enabled) => {
        const before = getVisibleDiffSections();
        diffRuntimeState.diffFilterEnabled = enabled === true;
        if (!diffRuntimeState.diffFilterEnabled) diffRuntimeState.diffSelectedSources = [];
        rerenderForFilter(before);
    };

    const toggleDiffSourceFilter = (source) => {
        if (!diffRuntimeState.diffFilterEnabled || !DIFF_SOURCE_SECTIONS.includes(source)) return;
        const before = getVisibleDiffSections();
        const selected = diffRuntimeState.diffSelectedSources.includes(source)
            ? diffRuntimeState.diffSelectedSources.filter(item => item !== source)
            : [...diffRuntimeState.diffSelectedSources, source];
        diffRuntimeState.diffSelectedSources = DIFF_SOURCE_SECTIONS.filter(item => selected.includes(item));
        rerenderForFilter(before);
    };


    const navigateDiffItems = (delta) => {
        const items = syncDiffNavState();
        if (!items.length) return;
        const current = diffRuntimeState.diffNavIndex;
        // 未定位时：向下取第一项、向上取最后一项；到两端后回绕，形成循环浏览。
        const next = current < 0
            ? (delta > 0 ? 0 : items.length - 1)
            : (current + delta + items.length) % items.length;
        diffRuntimeState.diffNavIndex = next;
        clearNavHighlight();
        const target = items[next];
        target.nodes.forEach(node => node.classList.add('blai-diff-nav-current'));
        // 只滚正文容器，不用 scrollIntoView：后者会连带滚动祖先与手机 visualViewport，
        // 每次定位累积一点偏移，最终把整块顶栏推出屏幕（净化对比吸顶失效的根因）。
        const content = document.getElementById('blai-diff-modal-content');
        const node = target.nodes[0];
        if (content && node) {
            const nodeRect = node.getBoundingClientRect();
            const contentRect = content.getBoundingClientRect();
            const nodeTop = nodeRect.top - contentRect.top + content.scrollTop;
            const center = nodeTop - (content.clientHeight - nodeRect.height) / 2;
            const max = Math.max(0, content.scrollHeight - content.clientHeight);
            content.scrollTo({ top: Math.min(Math.max(0, center), max), behavior: 'smooth' });
        }
        syncDiffNavState();
    };


    const syncDiffPickModeState = (msg) => {
        const enabled = diffRuntimeState.diffPickMode === true;
        const canPick = enabled && !!msg && typeof msg === 'object' && !isMessageDiffReverted(msg);
        $('#blai-diff-modal').toggleClass('blai-diff-pick-mode', canPick);
        $('#blai-diff-pick-bar').prop('hidden', !canPick);
        $('#blai-diff-pick-hint').text(DIFF_PICK_HINT);
        $('#blai-diff-pick-toggle').attr('title', canPick ? '退出撤回所选' : '勾选改写项后撤回所选');
        $('#blai-diff-pick-icon').attr('class', canPick ? 'fa-solid fa-list-check blai-related-active-icon' : 'fa-solid fa-list-check');
        $('#blai-diff-pick-text').text(canPick ? '退出勾选' : '撤回所选');
        if (!canPick) $('#blai-diff-modal-content .blai-diff-change-picked').removeClass('blai-diff-change-picked');
        syncDiffPickConfirmState();
    };


    const setDiffPickMode = (enabled, msg) => {
        const next = enabled === true;
        if (next && diffRuntimeState.diffRelatedRuleMode) {
            // 相关规则与撤回所选互斥；偏好已持久化，关掉时一并写回设置。
            extension_settings[extensionName].diffRelatedRuleEnabled = false;
            diffRuntimeState.diffRelatedRuleMode = false;
            saveSettingsDebounced();
            syncDiffRelatedModeState();
        }
        diffRuntimeState.diffPickMode = next;
        syncDiffPickModeState(msg);
    };


    const applySelectedDiffReverts = () => {
        const index = getCurrentDiffIndex();
        const msg = getDiffMessageByIndex(index);
        if (!Number.isInteger(index) || index < 0 || !msg || typeof msg !== 'object') return;
        if (diffRuntimeState.diffPickMode !== true || isMessageDiffReverted(msg)) return;
        const branchKey = getMessageDiffBranchKey(msg);
        const meta = getMessageDiffMeta(msg, branchKey);
        if (!meta) return;

        const items = collectPickedDiffItems($('#blai-diff-modal-content').get(0));
        const reverted = computePickedRevert(items, meta, msg.mes);
        if (!reverted) return;

        const commitResult = commitCurrentMessageText(msg, reverted.finalText, branchKey);
        if (!commitResult.ok) return;
        clearMessageDisplayText(msg);
        syncCurrentSwipeExtra(msg);
        if (meta.aiMes === null) {
            writeMessageDiffProgram(msg, branchKey, reverted.original, reverted.programText);
        } else {
            writeMessageDiffAiStage(msg, branchKey, reverted.original, reverted.aiText, reverted.programText);
        }
        markHostChatDirtyFromIndex(index);
        setDiffPickMode(false, msg);
        refreshMessageAfterRevertToggle(index, msg);
    };


    const refreshMessageAfterRevertToggle = (index, msg) => {
        const { chat } = getAppContext();
        if (!Number.isInteger(index) || index < 0 || !Array.isArray(chat) || !msg) return;
        refreshMessageDisplay(index, { allowReloadFallback: true, emitRenderedEvent: 'auto' });
        injectDiffButtons([index]);
        renderDiffModalContent(index);
        queueIncrementalChatSave();
    };


    const toggleCurrentDiffRevert = () => {
        const index = getCurrentDiffIndex();
        const msg = getDiffMessageByIndex(index);
        if (!Number.isInteger(index) || index < 0 || !msg || typeof msg !== 'object') return;

        if (isMessageDiffReverted(msg)) {
            recleanseDiffMessageAtIndex(index);
        } else {
            const branchKey = getMessageDiffBranchKey(msg);
            const diffMeta = getMessageDiffMeta(msg, branchKey);
            if (!diffMeta) {
                return;
            }
            const revertedText = computeRevertedText(msg.mes, diffMeta.programMes, diffMeta.originalMes);
            const commitResult = commitCurrentMessageText(msg, revertedText, branchKey);
            if (!commitResult.ok) {
                return;
            }
            clearMessageDisplayText(msg);
            syncCurrentSwipeExtra(msg);
            setMessageDiffReverted(msg, true, branchKey);
            markHostChatDirtyFromIndex(index);
        }

        closeDiffActionsMenu();
        refreshMessageAfterRevertToggle(index, msg);
    };


    return {
        syncDiffStats,
        syncDiffNavState,
        syncDiffPickModeState,
        syncDiffFilterControls,
        setDiffFilterEnabled,
        toggleDiffSourceFilter,
        navigateDiffItems,
        toggleCurrentDiffRevert,
        setDiffPickMode,
        syncDiffPickConfirmState,
        applySelectedDiffReverts,
        clearNavHighlight,
    };
}
