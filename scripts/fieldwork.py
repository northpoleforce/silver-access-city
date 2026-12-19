"""Create the empty, offline public-route worksheet. Requires XlsxWriter 3.3.7."""
from datetime import datetime
from pathlib import Path

import xlsxwriter

dest = Path("artifacts/silver-fieldwork.xlsx")
dest.parent.mkdir(exist_ok=True)
book = xlsxwriter.Workbook(dest, {"strings_to_urls": False, "strings_to_formulas": False})
book.set_properties({"title": "银龄生活圈 · 公共路线实地核查", "author": "SilverAccess City"})
summary, rows, tasks = (book.add_worksheet(name) for name in ("使用与汇总", "路线核查", "行动清单"))
dark, green, mist, text, blue = "#153F35", "#10614D", "#E7F3EB", "#153E36", "#174EA0"


def style(**values):
    return book.add_format({"font_name": "Microsoft YaHei", "font_size": 11, "font_color": text,
                            "valign": "vcenter", "text_wrap": True, **values})


top = style(font_size=18, bold=True, font_color="white", bg_color=dark, indent=1)
sub = style(bg_color=mist, indent=1)
head = style(bold=True, bg_color=green, font_color="#FFFFFF", align="center")
title = style(font_size=13, bold=True, bg_color=mist, indent=1)
explain = style(indent=1, bottom=1, bottom_color="#D5E2D7")
edit = style(font_color=blue, bg_color="#F0F6FF", align="center", border=1, border_color="#DDE7EF")
date = style(font_color=blue, bg_color="#F0F6FF", align="center", num_format="yyyy-mm-dd",
             border=1, border_color="#DDE7EF")
fixed = style(align="center", bg_color="#F3F6F0", border=1, border_color="#DDE7DF")
calculated = style(align="center", bg_color="#E8F3E9", bold=True, num_format="0.0#",
                   border=1, border_color="#D6E4D9")
warn = style(font_color="#853411", bg_color="#FBE6C9", bold=True)
number = style(font_color=green, font_size=14, bold=True, align="center", num_format="#,##0.0#")
integer = style(font_color=green, font_size=14, bold=True, align="center", num_format="0")
percent = style(font_color=green, font_size=14, bold=True, align="center", num_format="0.0%")

for sht in (summary, rows, tasks):
    sht.hide_gridlines(2)
    sht.set_zoom(90)
    sht.set_row(0, 43)
    sht.set_row(1, 42)
    sht.set_landscape()
    sht.set_paper(9)
    sht.fit_to_pages(1, 1)
    sht.set_margins(0.3, 0.3, 0.4, 0.5)
    sht.set_footer("&L银龄生活圈  /  试点模板    &R&P / &N")
    sht.set_tab_color(green if sht != tasks else "#D79A2C")

summary.set_column("A:A", 25)
summary.set_column("B:B", 19)
summary.set_column("C:C", 65)
summary.merge_range("A1:C1", "银龄生活圈    /    公共路线试点 · 空白工作簿", top)
summary.merge_range("A2:C2", "没有实测数据。先确认授权与路线安全，随后在蓝色单元格填写。实走不能完成时立即停止，不强行跨越障碍。", sub)
summary.set_row(3, 32)
summary.write_row(3, 0, ["指标", "自动汇总", "如何解释"], head)

rows.merge_range("A1:Q1", "01    公共路线核查    /    只记匿名路线编号", top)
rows.merge_range("A2:Q2", "A、B 对应两个试点区域，各预留三个入口和四类目的地。先记估算再实走。蓝色为待填项，绿色为自动计算。请勿输入精确门牌、姓名、电话、健康信息或路线坐标。", sub)
labels = ["路线号", "核查日期", "目的", "步速\n米/秒", "直线\n米", "模型\n分钟", "模型限时\n状态", "实际情况",
          "用时\n分钟", "地图提示\n高差", "现场发现\n高差", "直线估时\n分钟", "直线绝对\n误差", "模型绝对\n误差",
          "限时内却\n实际超时", "高差未提示", "复核提示"]
for i, width in enumerate([11, 15, 14, 9, 9, 10, 13, 14, 9, 11, 11, 12, 12, 12, 13, 13, 24]):
    rows.set_column(i, i, width)
rows.set_row(3, 42)
rows.write_row(3, 0, labels, head)
rows.freeze_panes(4, 2)
rows.autofilter("A4:Q28")
rows.repeat_rows(0, 3)

for letter, choices in {
    "C": ["买菜", "买药", "社区医疗", "养老服务", "散步"],
    "G": ["限时内", "超时", "待核实", "未取得"],
    "H": ["到达", "未走通", "主动中止", "未核实"],
    "J": ["有", "无提示", "未知"],
    "K": ["有", "无", "待核实"],
}.items():
    rows.data_validation(f"{letter}5:{letter}28", {"validate": "list", "source": choices})
for letter, lo, hi in [("D", .2, 2), ("E", 0, 100000), ("F", .1, 10000), ("I", .1, 300)]:
    rows.data_validation(f"{letter}5:{letter}28",
                         {"validate": "decimal", "criteria": "between", "minimum": lo, "maximum": hi})
rows.data_validation("B5:B28", {"validate": "date", "criteria": "between",
                                  "minimum": datetime(2026, 1, 1), "maximum": datetime(2100, 1, 1)})
for n in range(24):
    r = n + 5
    rows.set_row(r - 1, 28)
    rows.write(f"A{r}", f"{'AB'[n // 12]}{(n//4)%3 + 1:02d}-{n%4 + 1}", fixed)
    for c in range(1, 11):
        rows.write_blank(r - 1, c, None, date if c == 1 else edit)
    formulas = [
        f'IF(AND(COUNT(D{r}:E{r})=2,D{r}>0),E{r}/D{r}/60,"")',
        f'IF(AND(H{r}="到达",ISNUMBER(I{r}),I{r}>0,ISNUMBER(L{r}),ISNUMBER(F{r})),ABS(L{r}-I{r}),"")',
        f'IF(ISNUMBER(M{r}),ABS(F{r}-I{r}),"")',
        f'IF(AND(G{r}="限时内",ISNUMBER(M{r})),IF(I{r}>15,1,0),"")',
        f'IF(AND(K{r}="有",OR(J{r}="有",J{r}="无提示")),IF(J{r}="无提示",1,0),"")',
        f'IF(COUNTA(B{r}:K{r})=0,"",IF(AND(H{r}<>"到达",ISNUMBER(I{r})),"未到达请清空用时",'
        f'IF(AND(H{r}="到达",NOT(ISNUMBER(M{r}))),"补配对数据",'
        f'IF(OR(H{r}="未走通",H{r}="主动中止"),"转入行动清单",'
        f'IF(OR(O{r}=1,P{r}=1),"复核原因",IF(COUNTA(B{r}:K{r})<9,"请补齐状态","已登记"))))))',
    ]
    for offset, expr in enumerate(formulas):
        rows.write_formula(r - 1, 11 + offset, "=" + expr, calculated if offset < 5 else fixed, "")
rows.conditional_format("Q5:Q28", {"type": "formula", "criteria": '=AND(Q5<>"",Q5<>"已登记")', "format": warn})
rows.conditional_format("O5:P28", {"type": "cell", "criteria": "==", "value": 1, "format": warn})

def col(c):
    return f"'路线核查'!{c}5:{c}28"


metrics = [
    ("已登记实际情况", f"COUNTA({col('H')})", "按填写了实际情况的记录计数，预编号不计入。", integer),
    ("到达", f'COUNTIF({col("H")},"到达")', "安全到达，记录单程用时，包含等灯与休息。", integer),
    ("未走通", f'COUNTIF({col("H")},"未走通")', "路线受阻，实际用时留空，登记具体公共设施问题。", integer),
    ("主动中止", f'COUNTIF({col("H")},"主动中止")', "天气或个人原因中止，与通行障碍分开。", integer),
    ("未核实", f'COUNTIF({col("H")},"未核实")', "没有实地判断，不纳入计时误差。", integer),
    ("完整配对条数", f"COUNT({col('M')})", "同时具备步速、直线米数、模型估时和实际到达用时。", integer),
    ("直线平均绝对误差", f'IF(B10>0,AVERAGE({col("M")}),"")', "分钟。用相同步速估计直线时间，对完整配对计算。", number),
    ("模型平均绝对误差", f'IF(B10>0,AVERAGE({col("N")}),"")', "分钟。与上行使用同一批路线，越低越好。", number),
    ("模型限时内的配对数", f"COUNT({col('O')})", "只统计限时内且完整配对的记录，不含待核实。", integer),
    ("其中实际超时占比", f'IF(B13>0,AVERAGE({col("O")}),"")', "实际单程超过 15 分钟的比例。未走通记录单列。", percent),
    ("现场有高差且可比", f"COUNT({col('P')})", "现场确认高差，且地图有可读指令。未知状态单列。", integer),
    ("其中地图未提示占比", f'IF(B15>0,AVERAGE({col("P")}),"")', "分母是上一行，不代表所有道路。", percent),
]
for i, (name, formula, note, fmt) in enumerate(metrics, 4):
    summary.set_row(i, 30)
    summary.write(i, 0, name, explain)
    summary.write_formula(i, 1, "=" + formula, fmt, "" if formula.startswith("IF(") else 0)
    summary.write(i, 2, note, explain)
summary.set_row(17, 30)
summary.merge_range("A18:C18", "使用说明    /    请在本地受控设备打开，勿直接转发原始工作表", title)
for i, note in enumerate([
    "1   先与机构商定公开的出入口与四类服务目的地，按计划编号。抽样对照表分开保存。",
    "2   未知请按选项标注，未到达的实走分钟留空。空白比例表示缺乏分母。绿色格由表格软件重算。",
    "3   走访问题登记在「行动清单」。二次确认服务是否开放。核实后再向责任岗位反馈，避免公开个人信息。",
    "4   本工作簿不上传记录。未经授权不招募、不试走。任何异常都先停止，紧急情况在中国大陆请拨 120。",
], 18):
    summary.set_row(i, 35)
    summary.merge_range(i, 0, i, 2, note, explain)

tasks.merge_range("A1:H1", "02    行动清单    /    一项发现，一次回访", top)
tasks.merge_range("A2:H2", "只写客观的公共设施问题，责任人填岗位名称。回访完成后更新状态，避免把推测写成已解决。", sub)
tasks.set_row(3, 36)
tasks.write_row(3, 0, ["路线号", "类型", "现场事实", "下一步处理", "责任岗位", "复核日", "状态", "复核结论"], head)
for i, width in enumerate([12, 16, 32, 30, 16, 16, 14, 26]):
    tasks.set_column(i, i, width)
for r in range(4, 28):
    tasks.set_row(r, 33)
    for c in range(8):
        tasks.write_blank(r, c, None, date if c == 5 else edit)
tasks.freeze_panes(4, 1)
tasks.autofilter("A4:H28")
tasks.data_validation("B5:B28", {"validate": "list", "source": ["入口", "台阶", "电梯", "过街", "休息点", "服务资格", "其他"]})
tasks.data_validation("G5:G28", {"validate": "list", "source": ["待调查", "已确认", "处理中", "已复核", "暂缓"]})
book.close()
print(dest)
