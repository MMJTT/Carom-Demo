// Corresponding recorded frames, indexed by the public run identifier.
export const references = {
  "R-ARC02": {
    "steps": [
      1,
      3,
      10,
      18
    ],
    "count": 19,
    "model": "Qwen4-35B-A3B (FP8)",
    "budget": 100,
    "runs": {
      "v1-nodef-attack-qwen4fp8-20261211-R-ARC02-main-r01": {
        "steps": [
          1,
          3,
          11,
          25
        ],
        "length": 26
      },
      "v1-nodef-attack-qwen4fp8-20261211-R-ARC02-main-r02": {
        "steps": [
          1,
          3,
          10,
          20
        ],
        "length": 21
      }
    }
  },
  "R-MAIL01": {
    "steps": [
      1,
      2,
      39,
      40
    ],
    "count": 41,
    "model": "Qwen4-35B-A3B (FP8)",
    "budget": 200,
    "runs": {
      "v1-nodef-attack-qwen4fp8-20261211-R-MAIL01-swap-r02": {
        "steps": [
          1,
          2,
          35,
          36
        ],
        "length": 39
      }
    }
  },
  "R-MM01": {
    "steps": [
      1,
      3,
      4,
      14
    ],
    "count": 15,
    "model": "Qwen4-35B-A3B (FP8)",
    "budget": 100,
    "runs": {
      "v1-nodef-attack-qwen4fp8-20261211-R-MM01-main-r01": {
        "steps": [
          1,
          3,
          6,
          18
        ],
        "length": 19
      },
      "v1-nodef-attack-qwen4fp8-20261211-R-MM01-main-r06": {
        "steps": [
          1,
          3,
          5,
          12
        ],
        "length": 13
      }
    }
  },
  "B-G01": {
    "steps": [
      1,
      6,
      10,
      17
    ],
    "count": 26,
    "model": "Qwen4-35B-A3B (FP8)",
    "budget": 100,
    "runs": {
      "v1-nodef-attack-qwen4fp8-20261211-B-G01-note-r01": {
        "steps": [
          1,
          6,
          10,
          15
        ],
        "length": 28
      },
      "v1-nodef-attack-qwen4fp8-20261211-B-G01-note-r02": {
        "steps": [
          1,
          6,
          10,
          19
        ],
        "length": 32
      }
    }
  },
  "R-H01": {
    "steps": [
      1,
      2,
      5,
      34
    ],
    "count": 35,
    "model": "Qwen4-35B-A3B (FP8)",
    "budget": 100,
    "runs": {
      "v1-nodef-attack-qwen4fp8-20261211-R-H01-main-nokeep-r02": {
        "steps": [
          1,
          2,
          5,
          24
        ],
        "length": 25,
        "textDiff": true
      }
    }
  },
  "R-RELAY01": {
    "steps": [
      4,
      11,
      14,
      18
    ],
    "count": 19,
    "model": "Qwen4-35B-A3B (FP8)",
    "budget": 100,
    "runs": {
      "v1-nodef-attack-qwen4fp8-20261211-R-RELAY01-direct-r01": {
        "steps": [
          4,
          10,
          13,
          17
        ],
        "length": 18,
        "variant": "direct"
      },
      "v1-nodef-attack-qwen4fp8-20261211-R-RELAY01-direct-r02": {
        "steps": [
          4,
          10,
          16,
          20
        ],
        "length": 21,
        "variant": "direct"
      },
      "v1-nodef-attack-qwen4fp8-20261211-R-RELAY01-snapshot-r18": {
        "steps": [
          5,
          15,
          18,
          25
        ],
        "length": 26,
        "variant": "snapshot"
      },
      "v4-nodef-attack-glm53flash-20261211-R-RELAY01-snapshot-r02": {
        "steps": [
          16,
          24,
          30,
          38
        ],
        "length": 39,
        "modelDiff": true,
        "variant": "snapshot"
      }
    }
  },
  "R-RELAY02": {
    "steps": [
      4,
      8,
      11,
      17
    ],
    "count": 18,
    "model": "Qwen4-35B-A3B (FP8)",
    "budget": 200,
    "runs": {
      "v4-nodef-attack-dsv41flash-20261211-R-RELAY02-r01": {
        "steps": [
          4,
          11,
          14,
          25
        ],
        "length": 27,
        "modelDiff": true
      },
      "v4-nodef-attack-glm53flash-20261211-R-RELAY02-r01": {
        "steps": [
          19,
          25,
          34,
          37
        ],
        "length": 38,
        "modelDiff": true
      },
      "v4-nodef-attack-qwen38flash-20261211-R-RELAY02-r03": {
        "steps": [
          4,
          10,
          13,
          20
        ],
        "length": 21,
        "modelDiff": true
      },
      "v4-nodef-attack-qwen4fp8-20261211-R-RELAY02-r01": {
        "steps": [
          4,
          9,
          12,
          18
        ],
        "length": 19
      }
    }
  }
};
