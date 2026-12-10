// 東勢國小向日葵班大亂鬥 - 完整客製化 atlas.js（2400x1350 與 2720x1530 全角色精準座標）
const ATLAS = {
  // ===== 校園立體地標（放入 img/sheets/ 對應的去背 PNG） =====
  // 格式：[圖檔名(不含.png), x, y, 寬, 高, 錨點X, 錨點Y]
  'pr_stage':    ['my_stage',    0, 0, 1024, 768, 512, 768],
  'pr_elephant': ['my_elephant', 0, 0, 1024, 768, 512, 768],
  'pr_pavilion': ['my_pavilion', 0, 0, 1024, 768, 512, 768],
  'pr_gym':      ['my_gym',      0, 0, 1024, 768, 512, 768],

  // ===== 跑道道具與障礙物 =====
  'pr_bleach': ['prop_bleachers_cheer', 2, 2, 225, 192, 111, 191],
  'pr_bleach1': ['prop_bleachers_cheer', 231, 2, 224, 192, 111, 191],
  'pr_bleach2': ['prop_bleachers_cheer', 459, 2, 225, 192, 111, 191],
  'pr_bleach3': ['prop_bleachers_cheer', 688, 2, 224, 192, 110, 191],
  'pr_cone': ['prop_cones', 2, 2, 152, 173, 75, 172],
  'pr_cone_down': ['prop_cones', 469, 2, 166, 129, 82, 128],
  'pr_cone2': ['prop_cones', 158, 2, 152, 172, 75, 171],
  'pr_cone3': ['prop_cones', 314, 2, 151, 172, 74, 171],
  'pr_flag': ['prop_flags_wave', 2, 2, 148, 208, 44, 207],
  'pr_flag1': ['prop_flags_wave', 154, 2, 147, 208, 33, 207],
  'pr_flag2': ['prop_flags_wave', 305, 2, 147, 208, 42, 207],
  'pr_flag3': ['prop_flags_wave', 456, 2, 146, 208, 41, 207],
  'pr_hurdle': ['prop_hurdles', 2, 2, 189, 144, 94, 143],
  'pr_hurdle_down': ['prop_hurdles', 580, 2, 214, 115, 119, 118],
  'pr_hurdle2': ['prop_hurdles', 195, 2, 189, 144, 94, 143],
  'pr_hurdle3': ['prop_hurdles', 388, 2, 188, 144, 94, 143],
  'pr_tree': ['prop_trees', 2, 2, 198, 195, 100, 194],
  'pr_tree2': ['prop_trees', 204, 2, 153, 221, 76, 220],
  'pr_tree3': ['prop_trees', 361, 2, 173, 203, 86, 202],
  'pr_tree4': ['prop_trees', 538, 2, 201, 185, 115, 184],

  // ===== 1. 小睿睿（槽位 witch：2720x1530 四格橫排 -> 單格 680x1530） =====
  'witch_r0': ['witch_run', 0, 0, 680, 1530, 340, 1530],
  'witch_r1': ['witch_run', 680, 0, 680, 1530, 340, 1530],
  'witch_r2': ['witch_run', 1360, 0, 680, 1530, 340, 1530],
  'witch_r3': ['witch_run', 2040, 0, 680, 1530, 340, 1530],
  'witch_ar0': ['witch_atkr', 0, 0, 680, 1530, 340, 1530],
  'witch_ar1': ['witch_atkr', 680, 0, 680, 1530, 340, 1530],
  'witch_ar2': ['witch_atkr', 1360, 0, 680, 1530, 340, 1530],
  'witch_ar3': ['witch_atkr', 2040, 0, 680, 1530, 340, 1530],
  'witch_sp0': ['witch_super', 0, 0, 680, 1530, 340, 1530],
  'witch_sp1': ['witch_super', 680, 0, 680, 1530, 340, 1530],
  'witch_sp2': ['witch_super', 1360, 0, 680, 1530, 340, 1530],
  'witch_sp3': ['witch_super', 2040, 0, 680, 1530, 340, 1530],

  // ===== 2. 小晴（槽位 principal：2720x1530 四格橫排 -> 單格 680x1530） =====
  'principal_r0': ['principal_run', 0, 0, 680, 1530, 340, 1530],
  'principal_r1': ['principal_run', 680, 0, 680, 1530, 340, 1530],
  'principal_r2': ['principal_run', 1360, 0, 680, 1530, 340, 1530],
  'principal_r3': ['principal_run', 2040, 0, 680, 1530, 340, 1530],
  'principal_ar0': ['principal_atkr', 0, 0, 680, 1530, 340, 1530],
  'principal_ar1': ['principal_atkr', 680, 0, 680, 1530, 340, 1530],
  'principal_ar2': ['principal_atkr', 1360, 0, 680, 1530, 340, 1530],
  'principal_ar3': ['principal_atkr', 2040, 0, 680, 1530, 340, 1530],
  'principal_sp0': ['principal_super', 0, 0, 680, 1530, 340, 1530],
  'principal_sp1': ['principal_super', 680, 0, 680, 1530, 340, 1530],
  'principal_sp2': ['principal_super', 1360, 0, 680, 1530, 340, 1530],
  'principal_sp3': ['principal_super', 2040, 0, 680, 1530, 340, 1530],

  // ===== 3. 呈呈（槽位 editor：2720x1530 四格橫排 -> 單格 680x1530） =====
  'editor_r0': ['editor_run', 0, 0, 680, 1530, 340, 1530],
  'editor_r1': ['editor_run', 680, 0, 680, 1530, 340, 1530],
  'editor_r2': ['editor_run', 1360, 0, 680, 1530, 340, 1530],
  'editor_r3': ['editor_run', 2040, 0, 680, 1530, 340, 1530],
  'editor_ar0': ['editor_atkr', 0, 0, 680, 1530, 340, 1530],
  'editor_ar1': ['editor_atkr', 680, 0, 680, 1530, 340, 1530],
  'editor_ar2': ['editor_atkr', 1360, 0, 680, 1530, 340, 1530],
  'editor_ar3': ['editor_atkr', 2040, 0, 680, 1530, 340, 1530],
  'editor_sp0': ['editor_super', 0, 0, 680, 1530, 340, 1530],
  'editor_sp1': ['editor_super', 680, 0, 680, 1530, 340, 1530],
  'editor_sp2': ['editor_super', 1360, 0, 680, 1530, 340, 1530],
  'editor_sp3': ['editor_super', 2040, 0, 680, 1530, 340, 1530],

  // ===== 4. 東勢小武（槽位 coach：2400x1350 四格橫排 -> 單格 600x1350） =====
  'coach_r0': ['coach_run', 0, 0, 600, 1350, 300, 1350],
  'coach_r1': ['coach_run', 600, 0, 600, 1350, 300, 1350],
  'coach_r2': ['coach_run', 1200, 0, 600, 1350, 300, 1350],
  'coach_r3': ['coach_run', 1800, 0, 600, 1350, 300, 1350],
  'coach_ar0': ['coach_atkr', 0, 0, 600, 1350, 300, 1350],
  'coach_ar1': ['coach_atkr', 600, 0, 600, 1350, 300, 1350],
  'coach_ar2': ['coach_atkr', 1200, 0, 600, 1350, 300, 1350],
  'coach_ar3': ['coach_atkr', 1800, 0, 600, 1350, 300, 1350],
  'coach_sp0': ['coach_super', 0, 0, 600, 1350, 300, 1350],
  'coach_sp1': ['coach_super', 600, 0, 600, 1350, 300, 1350],
  'coach_sp2': ['coach_super', 1200, 0, 600, 1350, 300, 1350],
  'coach_sp3': ['coach_super', 1800, 0, 600, 1350, 300, 1350],

  // ===== 5. 調皮作業小怪（槽位 minion：2720x1530 四格橫排 -> 單格 680x1530） =====
  'minion_r0': ['minion_run', 0, 0, 680, 1530, 340, 1530],
  'minion_r1': ['minion_run', 680, 0, 680, 1530, 340, 1530],
  'minion_r2': ['minion_run', 1360, 0, 680, 1530, 340, 1530],
  'minion_r3': ['minion_run', 2040, 0, 680, 1530, 340, 1530],

  // ===== 6. 中型怪人 1：搗蛋鬼（槽位 rhino：2720x1530 四格橫排 -> 單格 680x1530） =====
  'rhino_r0': ['rhino_run', 0, 0, 680, 1530, 340, 1530],
  'rhino_r1': ['rhino_run', 680, 0, 680, 1530, 340, 1530],
  'rhino_r2': ['rhino_run', 1360, 0, 680, 1530, 340, 1530],
  'rhino_r3': ['rhino_run', 2040, 0, 680, 1530, 340, 1530],

  // ===== 7. 中型怪人 2：懶惰鬼（槽位 typhoon：2720x1530 四格橫排 -> 單格 680x1530） =====
  'typhoon_r0': ['typhoon_run', 0, 0, 680, 1530, 340, 1530],
  'typhoon_r1': ['typhoon_run', 680, 0, 680, 1530, 340, 1530],
  'typhoon_r2': ['typhoon_run', 1360, 0, 680, 1530, 340, 1530],
  'typhoon_r3': ['typhoon_run', 2040, 0, 680, 1530, 340, 1530],

  // ===== 8. 中型怪人 3：固執怪（槽位 virus：2720x1530 四格橫排 -> 單格 680x1530） =====
  'virus_r0': ['virus_run', 0, 0, 680, 1530, 340, 1530],
  'virus_r1': ['virus_run', 680, 0, 680, 1530, 340, 1530],
  'virus_r2': ['virus_run', 1360, 0, 680, 1530, 340, 1530],
  'virus_r3': ['virus_run', 2040, 0, 680, 1530, 340, 1530],

  // ===== 9. 終極大魔王：魔鬼教頭（槽位 president：2400x1350 四格橫排 -> 單格 600x1350） =====
  'president_r0': ['president_run', 0, 0, 600, 1350, 300, 1350],
  'president_r1': ['president_run', 600, 0, 600, 1350, 300, 1350],
  'president_r2': ['president_run', 1200, 0, 600, 1350, 300, 1350],
  'president_r3': ['president_run', 1800, 0, 600, 1350, 300, 1350],
  'president_ar0': ['president_atkr', 0, 0, 600, 1350, 300, 1350],
  'president_ar1': ['president_atkr', 600, 0, 600, 1350, 300, 1350],
  'president_ar2': ['president_atkr', 1200, 0, 600, 1350, 300, 1350],
  'president_ar3': ['president_atkr', 1800, 0, 600, 1350, 300, 1350],

  // ===== 打擊特效 =====
  'fx_impact_burst0': ['fx_impact_burst', 2, 2, 64, 64, 31, 32],
  'fx_impact_burst1': ['fx_impact_burst', 70, 2, 162, 137, 79, 68],
  'fx_impact_burst2': ['fx_impact_burst', 236, 2, 147, 120, 73, 60],
  'fx_impact_burst3': ['fx_impact_burst', 387, 2, 85, 93, 50, 46],
};
