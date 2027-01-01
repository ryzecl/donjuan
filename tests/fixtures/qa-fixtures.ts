export interface MoneySnapshot {
  S: number;
  D: number;
  A: number;
  R: number;
  H: number;
  F: number;
  T: number;
}

export interface QaStepA {
  id: string;
  label: string;
  deltaS: number;
  deltaD: number;
  deltaR: number;
  deltaH: number;
  countsAsExpense: boolean;
  countsAsIncome: boolean;
  expected: MoneySnapshot;
}

export interface QaFixtureA {
  timezone: string;
  steps: QaStepA[];
  expectedFinalReport: {
    expenseCount: number;
    totalExpense: number;
    totalIncome: number;
    netSavingsChange: number;
  };
}

export const QA_FIXTURE_A: QaFixtureA = {
  timezone: "Asia/Jakarta",
  steps: [
    {
      id: "A1",
      label: "Setup termasuk tabungan",
      deltaS: 3_500_000,
      deltaD: 500_000,
      deltaR: 0,
      deltaH: 0,
      countsAsExpense: false,
      countsAsIncome: false,
      expected: {
        S: 3_500_000,
        D: 500_000,
        A: 3_000_000,
        R: 0,
        H: 0,
        F: 3_000_000,
        T: 500_000,
      },
    },
    {
      id: "A2",
      label: "Rencanakan UKT 1500000 dan paylater 500000",
      deltaS: 0,
      deltaD: 0,
      deltaR: 2_000_000,
      deltaH: 0,
      countsAsExpense: false,
      countsAsIncome: false,
      expected: {
        S: 3_500_000,
        D: 500_000,
        A: 3_000_000,
        R: 2_000_000,
        H: 0,
        F: 1_000_000,
        T: 500_000,
      },
    },
    {
      id: "A3",
      label: "Bayar paylater sesuai estimasi",
      deltaS: -500_000,
      deltaD: 0,
      deltaR: -500_000,
      deltaH: 0,
      countsAsExpense: true,
      countsAsIncome: false,
      expected: {
        S: 3_000_000,
        D: 500_000,
        A: 2_500_000,
        R: 1_500_000,
        H: 0,
        F: 1_000_000,
        T: 500_000,
      },
    },
    {
      id: "A4",
      label: "Belanja harian 700000",
      deltaS: -700_000,
      deltaD: 0,
      deltaR: 0,
      deltaH: 0,
      countsAsExpense: true,
      countsAsIncome: false,
      expected: {
        S: 2_300_000,
        D: 500_000,
        A: 1_800_000,
        R: 1_500_000,
        H: 0,
        F: 300_000,
        T: 500_000,
      },
    },
    {
      id: "A5",
      label: "Masukkan mic 750000 tanpa tabungan",
      deltaS: 0,
      deltaD: 0,
      deltaR: 750_000,
      deltaH: 0,
      countsAsExpense: false,
      countsAsIncome: false,
      expected: {
        S: 2_300_000,
        D: 500_000,
        A: 1_800_000,
        R: 2_250_000,
        H: 0,
        F: -450_000,
        T: 500_000,
      },
    },
    {
      id: "A6",
      label: "Setujui cadangan 450000",
      deltaS: 0,
      deltaD: 0,
      deltaR: 0,
      deltaH: 450_000,
      countsAsExpense: false,
      countsAsIncome: false,
      expected: {
        S: 2_300_000,
        D: 500_000,
        A: 1_800_000,
        R: 2_250_000,
        H: 450_000,
        F: 0,
        T: 50_000,
      },
    },
    {
      id: "A7",
      label: "Beli mic aktual 700000, konfirmasi tarik 400000",
      deltaS: -700_000,
      deltaD: -400_000,
      deltaR: -750_000,
      deltaH: -450_000,
      countsAsExpense: true,
      countsAsIncome: false,
      expected: {
        S: 1_600_000,
        D: 100_000,
        A: 1_500_000,
        R: 1_500_000,
        H: 0,
        F: 0,
        T: 100_000,
      },
    },
    {
      id: "A8",
      label: "Bayar UKT",
      deltaS: -1_500_000,
      deltaD: 0,
      deltaR: -1_500_000,
      deltaH: 0,
      countsAsExpense: true,
      countsAsIncome: false,
      expected: {
        S: 100_000,
        D: 100_000,
        A: 0,
        R: 0,
        H: 0,
        F: 0,
        T: 100_000,
      },
    },
  ],
  expectedFinalReport: {
    expenseCount: 4,
    totalExpense: 3_400_000,
    totalIncome: 0,
    netSavingsChange: -400_000,
  },
};

export interface RolloverItem {
  id: string;
  label: string;
  groupKind: "wajib" | "subscription" | "needs" | "wishes";
  amount: number;
  decision: "carry" | "release";
}

export interface QaFixtureB1 {
  timezone: string;
  closeDate: string;
  previousPositionDate: string;
  previousPosition: {
    S: number;
    D: number;
  };
  openItems: RolloverItem[];
  depositAmount: number;
  salaryAmount: number;
  expected: {
    carriedR: number;
    divisible: number;
    spare: number;
    newPosition: MoneySnapshot;
    incomeCount: number;
  };
}

export const QA_FIXTURE_B1: QaFixtureB1 = {
  timezone: "Asia/Jakarta",
  closeDate: "2027-02-25",
  previousPositionDate: "2027-02-24",
  previousPosition: {
    S: 800_000,
    D: 0,
  },
  openItems: [
    {
      id: "debt-1",
      label: "Utang",
      groupKind: "wajib",
      amount: 200_000,
      decision: "carry",
    },
    {
      id: "needs-1",
      label: "Needs",
      groupKind: "needs",
      amount: 65_000,
      decision: "carry",
    },
    {
      id: "wish-1",
      label: "Wish",
      groupKind: "wishes",
      amount: 350_000,
      decision: "release",
    },
  ],
  depositAmount: 300_000,
  salaryAmount: 4_500_000,
  expected: {
    carriedR: 265_000,
    divisible: 535_000,
    spare: 235_000,
    newPosition: {
      S: 5_300_000,
      D: 300_000,
      A: 5_000_000,
      R: 265_000,
      H: 0,
      F: 4_735_000,
      T: 300_000,
    },
    incomeCount: 1,
  },
};

export interface QaAnchorCaseB5 {
  id: string;
  anchorDay: number;
  startDate: string;
  expectedSequence: [string, string, string];
}

export const QA_FIXTURE_B5: QaAnchorCaseB5[] = [
  {
    id: "B5-2027",
    anchorDay: 31,
    startDate: "2027-01-31",
    expectedSequence: ["2027-01-31", "2027-02-28", "2027-03-31"],
  },
  {
    id: "B5-2028",
    anchorDay: 31,
    startDate: "2028-01-31",
    expectedSequence: ["2028-01-31", "2028-02-29", "2028-03-31"],
  },
];
