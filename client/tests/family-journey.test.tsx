// @vitest-environment jsdom
import { cleanup, render, screen, within, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { visitKey, savedVisits, saveVisit } from '../src/savedVisits';
import { localDemo } from '../src/api';

const network = vi.fn();
const button = (name: string | RegExp) => screen.getAllByRole('button', { name })[0];
const dialog = () => within(screen.getByRole('dialog'));
function open(live = false) {
  const mode = document.createElement('meta');
  mode.name = 'silver-search';
  mode.content = live ? 'live' : 'demo';
  document.head.append(mode);
  render(<App />);
  return userEvent.setup();
}
beforeEach(() => {
  network.mockReset();
  vi.stubGlobal('fetch', network);
  vi.stubGlobal(
    'matchMedia',
    vi.fn((q: string) => ({ matches: q.includes('max-width') })),
  );
  vi.stubGlobal('scrollTo', vi.fn());
  HTMLElement.prototype.scrollIntoView = vi.fn();
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
  history.replaceState({}, '', '/');
  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    get length() {
      return storage.size;
    },
    key: (index: number) => Array.from(storage.keys())[index] ?? null,
    setItem: (k: string, v: string) => storage.set(k, v),
    getItem: (k: string) => storage.get(k) ?? null,
    removeItem: (k: string) => storage.delete(k),
    clear: () => storage.clear(),
  });
});
afterEach(() => {
  cleanup();
  document.head.querySelector('meta[name="silver-search"]')?.remove();
  vi.unstubAllGlobals();
});
describe('家庭端完整旅程', () => {
  it('无 Key 切换画像、查看社区门诊、试算休息和实走反馈均不触网', async () => {
    const user = open();
    await user.click(button('大字模式'));
    expect(document.documentElement.classList.contains('large')).toBe(true);
    await user.click(button('轮椅助行'));
    expect(button('轮椅助行').getAttribute('aria-pressed')).toBe('true');
    await user.click(button('慢行拄杖'));
    await user.click(button(/^社区医疗/));
    expect(dialog().getByText('17.1 分钟')).toBeTruthy();
    await user.click(dialog().getByRole('button', { name: '多休息一分钟' }));
    expect(dialog().getByText('18.1 分钟')).toBeTruthy();
    await user.click(dialog().getByRole('button', { name: '记实走用时' }));
    const option = screen.getByRole('combobox', { name: '选择路线' }) as HTMLSelectElement;
    expect(option.selectedOptions[0].textContent).toContain('社区医疗');
    await user.click(button('未走通'));
    await user.click(button('分享核查报告'));
    expect(dialog().getByText(/未走通/).textContent).toContain('示例练习');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(button('两地对比'));
    expect(screen.getByRole('alert').textContent).toContain('A 的社区医疗路线');
    expect(network).not.toHaveBeenCalled();
  });
  it('换到 B 的未走通记录也会优先出现在助手对比里', async () => {
    const user = open();
    await user.click(button(/^社区医疗/));
    await user.click(dialog().getByRole('button', { name: '记实走用时' }));
    await user.click(button('未走通'));
    await user.click(button('两地对比'));
    await user.click(button('交换两地'));
    await user.click(button('护航助手'));
    await user.click(dialog().getByRole('button', { name: '对比这两个地点' }));
    const warning = (await dialog().findByText(/曾记录为未走通/)).textContent ?? '';
    expect(warning).toMatch(/^B · 翠苑一区的社区医疗路线/);
    expect(warning).toContain('请先核实或改道');
    expect(network).not.toHaveBeenCalled();
  });
  it('追问休息沿用上一条路线，详情带上实际试算值，重新打开则恢复默认', async () => {
    const user = open();
    await user.click(button('护航助手'));
    await user.type(dialog().getByRole('textbox'), '到社区医院要多久？{Enter}');
    await dialog().findByText(/14.1 分钟/);
    await user.type(dialog().getByRole('textbox'), '歇五分钟呢？{Enter}');
    expect(await dialog().findByText(/休息 5 分钟后/)).toBeTruthy();
    await user.click(dialog().getAllByRole('button', { name: '打开路线详情' })[1]);
    expect(dialog().getByText('19.1 分钟')).toBeTruthy();
    await user.keyboard('{Escape}');
    await user.click(button(/^社区医疗/));
    expect(dialog().getByText('17.1 分钟')).toBeTruthy();
    expect(network).not.toHaveBeenCalled();
  });
  it('复制路线包含助手试算与用户调整后的休息时长，标注来源及未走通结果', async () => {
    const user = open();
    await user.click(button(/^社区医疗/));
    await user.click(dialog().getByRole('button', { name: '记实走用时' }));
    await user.click(button('未走通'));
    await user.click(button('护航助手'));
    await user.type(dialog().getByRole('textbox'), '社区门诊歇五分钟呢？{Enter}');
    await user.click(await dialog().findByRole('button', { name: '打开路线详情' }));
    await user.click(dialog().getByRole('button', { name: '复制路线提醒' }));
    const original = await navigator.clipboard.readText();
    for (const label of [
      '演示样例',
      '示例练习',
      '未走通',
      '14.1 分钟',
      '歇 5 分钟',
      '19.1 分钟',
      '北京时间',
    ])
      expect(original).toContain(label);
    await user.click(dialog().getByRole('button', { name: '多休息一分钟' }));
    await user.click(dialog().getByRole('button', { name: '复制路线提醒' }));
    const modified = await navigator.clipboard.readText();
    expect(modified).toContain('歇 6 分钟，单程约 20.1 分钟');
    expect(modified).not.toContain('19.1 分钟');
    expect(network).not.toHaveBeenCalled();
  });
  it('核查默认不存储，选择保存后可撤回，再切换地点不会借用上次答案', async () => {
    const user = open();
    await user.click(button('现场核查'));
    await user.click(button('有问题'));
    await user.type(screen.getByRole('textbox', { name: '楼栋电梯现场备注1' }), '北门台阶');
    const key = 'silver.v2.' + visitKey(localDemo('hz-cuiyuan'));
    expect(localStorage.getItem(key)).toBeNull();
    await user.click(screen.getByRole('checkbox'));
    expect(localStorage.getItem(key)).toContain('北门台阶');
    await user.click(screen.getByRole('checkbox'));
    expect(localStorage.getItem(key)).toBeNull();
    await user.click(button('换地点'));
    await user.click(dialog().getByRole('button', { name: /良渚文化村/ }));
    expect(screen.getByText(/已核查 0/)).toBeTruthy();
    await user.click(button('换地点'));
    await user.click(dialog().getByRole('button', { name: /翠苑一区/ }));
    expect(screen.getByDisplayValue('北门台阶')).toBeTruthy();
    await user.click(button('清空本地点'));
    await user.click(button('确认清空本地点？'));
    expect(screen.queryByDisplayValue('北门台阶')).toBeNull();
    expect(network).not.toHaveBeenCalled();
  });
  it('本机核查记录可跨刷新找回、取消删除或删除，不会清除其他站内设置', async () => {
    const user = open();
    await user.click(button('现场核查'));
    await user.click(button('有问题'));
    await user.click(screen.getByRole('checkbox'));
    await user.type(screen.getByRole('textbox', { name: '楼栋电梯现场备注1' }), '需要坡道');
    expect(savedVisits()).toMatchObject([{ demoId: 'hz-cuiyuan', count: 1 }]);
    cleanup();
    history.replaceState({}, '', '/');
    render(<App />);
    await user.click(button('更多工具'));
    await user.click(dialog().getByRole('button', { name: /本机核查记录/ }));
    await user.click(dialog().getByRole('button', { name: '继续核查' }));
    expect(screen.getByDisplayValue('需要坡道')).toBeTruthy();
    await user.click(button('查看本机记录'));
    await user.click(dialog().getByRole('button', { name: '删除记录' }));
    await user.click(dialog().getByRole('button', { name: '取消删除' }));
    expect(savedVisits()).toHaveLength(1);
    await user.click(dialog().getByRole('button', { name: '删除记录' }));
    await user.click(dialog().getByRole('button', { name: '确认删除' }));
    expect(dialog().getByText('还没有保存的地点')).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(screen.queryByDisplayValue('需要坡道')).toBeNull();
    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(false);
    expect(localStorage.getItem('silver.v2.large')).toBe('no');
    expect(network).not.toHaveBeenCalled();
  });
  it('重新确认真实起点需要主动操作，匹配入口后才恢复', async () => {
    const user = open(true);
    const place = {
      ...localDemo('hz-cuiyuan'),
      dataSourceMode: 'live_amap' as const,
      queryAddress: '翠苑一区',
    };
    const key = 'silver.v2.' + visitKey(place);
    saveVisit(place, { checks: { entrance: { answer: 'issue', note: '斜坡' } } });
    expect(localStorage.getItem(key)).not.toContain(place.requestId);
    expect(localStorage.getItem(key)).not.toContain('walkingAudits');
    await user.click(button('更多工具'));
    await user.click(dialog().getByRole('button', { name: /本机核查记录/ }));
    await user.click(dialog().getByRole('button', { name: '重新确认起点' }));
    expect(network).not.toHaveBeenCalled();
    network.mockResolvedValueOnce(
      Response.json({
        places: [
          { placeId: 'b', name: '西门', district: '杭州', address: '测试', kind: '出入口' },
          { placeId: 'a', name: '翠苑一区', district: '杭州', address: '测试', kind: '住宅' },
        ],
      }),
    );
    network.mockResolvedValueOnce(Response.json({ ...place, location: { lng: 120, lat: 30 } }));
    network.mockResolvedValueOnce(Response.json(place));
    await user.click(dialog().getByRole('button', { name: '搜索' }));
    await user.click(await dialog().findByRole('button', { name: /西门/ }));
    expect(await dialog().findByText(/这不是当时保存的出发点/)).toBeTruthy();
    expect(localStorage.getItem(key)).toContain('斜坡');
    await user.click(dialog().getByRole('button', { name: /翠苑一区/ }));
    expect(await screen.findByDisplayValue('斜坡')).toBeTruthy();
  });
  it('损坏和旧版记录仍能从本机列表移除，禁用存储不会中断核查', async () => {
    localStorage.setItem('silver.v2.visit.demo.old', 'not-json');
    expect(savedVisits()?.[0].name).toContain('旧版');
    vi.stubGlobal('localStorage', {
      get length() {
        throw new Error('no storage');
      },
    });
    expect(savedVisits()).toBeNull();
    const user = open();
    await user.click(button('现场核查'));
    await user.click(button('已确认'));
    await user.click(screen.getByRole('checkbox'));
    expect(screen.getByText('无法在本机保存，请下载报告。')).toBeTruthy();
    expect(screen.getByText(/已核查 1/)).toBeTruthy();
  });
  it('助手快捷入口、追问和紧急提醒都在本机执行', async () => {
    const user = open(true);
    await user.click(button('护航助手'));
    await user.click(dialog().getByRole('button', { name: '看看天气，能出门吗？' }));
    expect(await dialog().findByText(/天气示例/)).toBeTruthy();
    await user.click(dialog().getByRole('button', { name: '买药要走多久？' }));
    await user.click(await dialog().findByRole('button', { name: '打开路线详情' }));
    expect(dialog().getByText(/海王星辰/)).toBeTruthy();
    await user.keyboard('{Escape}');
    await user.click(button('护航助手'));
    await user.type(dialog().getByRole('textbox'), '母亲胸痛能走去医院吗{Enter}');
    expect(dialog().getByRole('link', { name: '拨打 120' }).getAttribute('href')).toBe('tel:120');
    expect(dialog().queryByText('打开路线详情')).toBeNull();
    expect(network).not.toHaveBeenCalled();
  });
  it('紧急提示会收起之前的路线与输入框，主动返回后开启全新咨询', async () => {
    const user = open(true);
    await user.click(button('护航助手'));
    await user.click(dialog().getByRole('button', { name: '买菜要多久？' }));
    await dialog().findByRole('button', { name: '打开路线详情' });
    await user.type(dialog().getByRole('textbox'), '怎么联系救护车{Enter}');
    expect(dialog().getByRole('alert').textContent).toContain('120');
    expect(dialog().queryByRole('button', { name: '打开路线详情' })).toBeNull();
    expect(dialog().queryByRole('textbox')).toBeNull();
    expect(document.activeElement).toBe(dialog().getByRole('heading', { name: /紧急情况/ }));
    await user.click(dialog().getByRole('button', { name: /重新咨询日常出行/ }));
    expect(dialog().queryByRole('alert')).toBeNull();
    expect(dialog().queryByText(/联系救护车/)).toBeNull();
    await user.type(dialog().getByRole('textbox'), '歇三分钟呢？{Enter}');
    expect(await dialog().findByText(/3\/5/)).toBeTruthy();
    expect(network).not.toHaveBeenCalled();
  });
  it('真实地点必须主动搜索，先在本机拦下房号，找不到时仍保留原来的示例标识', async () => {
    const user = open(true);
    const input = screen.getByRole('searchbox', { name: '搜索城市和小区' });
    await user.type(input, '花园306室{Enter}');
    expect(await dialog().findByRole('alert')).toBeTruthy();
    expect(network).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    await user.clear(input);
    network.mockResolvedValueOnce(Response.json({ places: [] }));
    await user.type(input, '没有对应结果的小区{Enter}');
    await waitFor(() => expect(network).toHaveBeenCalledTimes(1));
    expect(await dialog().findByText(/没有找到匹配/)).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('heading', { name: /翠苑一区/ })).toBeTruthy();
    expect(screen.getAllByText('演示样例').length).toBeGreaterThan(0);
  });
  it('对比切换到另一个起点后仍可回到完整的五条路线', async () => {
    const user = open();
    await user.click(button('护航助手'));
    await user.click(dialog().getByRole('button', { name: '对比这两个地点' }));
    await user.click(await dialog().findByRole('button', { name: '打开对比' }));
    expect(screen.getByText(/仅按双方共同/)).toBeTruthy();
    await user.click(button('交换两地'));
    await user.click(screen.getAllByRole('button', { name: '看生活圈' })[1]);
    expect(screen.getByRole('heading', { name: /翠苑一区/ })).toBeTruthy();
    expect(document.querySelectorAll('.routes .routepick')).toHaveLength(5);
    expect(network).not.toHaveBeenCalled();
  });
});
