const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const ExcelJS = require("exceljs");

const app = express();

/* ==========================
 CONFIGURAÇÕES
========================== */

app.use(cors());
app.use(express.json());
app.use(express.static("public"));

/* ==========================
 MONGODB
========================== */

const MONGODB_URI =
  process.env.MONGODB_URI ||
  "mongodb://127.0.0.1:27017/chamados_links";

mongoose
  .connect(MONGODB_URI)
  .then(() => {
    console.log("✅ MongoDB conectado com sucesso");
  })
  .catch((err) => {
    console.error("❌ Erro ao conectar MongoDB:", err.message);
  });

mongoose.connection.on("error", (err) => {
  console.error("Erro MongoDB:", err.message);
});

/* ==========================
 MODEL
========================== */

const ChamadoSchema = new mongoose.Schema({
  unidade: {
    type: String,
    required: true
  },

  protocolo: {
    type: String,
    required: true
  },

  status: {
    type: String,
    default: "Aberto"
  },

  data_abertura: {
    type: Date,
    default: Date.now
  },

  data_fechamento: {
    type: Date,
    default: null
  }
});

const Chamado = mongoose.model(
  "Chamado",
  ChamadoSchema
);

/* ==========================
 FUNÇÃO DATA BR
========================== */

function formatarDataBR(data) {
  if (!data) {
    return "";
  }

  return new Date(data).toLocaleString("pt-BR", {
    timeZone: "America/Recife"
  });
}

/* ==========================
 STATUS
========================== */

app.get("/api/status", (req, res) => {
  res.json({
    sistema: "Controle de Links",
    status:
      mongoose.connection.readyState === 1
        ? "Online"
        : "Banco de dados desconectado",
    mongodb:
      mongoose.connection.readyState === 1
        ? "Conectado"
        : "Desconectado",
    data: formatarDataBR(new Date())
  });
});

/* ==========================
 LISTAR CHAMADOS
========================== */

app.get("/api/chamados", async (req, res) => {
  try {
    const chamados = await Chamado.find()
      .sort({ data_abertura: -1 });

    const resultado = chamados.map((chamado) => ({
      id: chamado._id,
      unidade: chamado.unidade,
      protocolo: chamado.protocolo,
      status: chamado.status,
      data_abertura: formatarDataBR(
        chamado.data_abertura
      ),
      data_fechamento: formatarDataBR(
        chamado.data_fechamento
      )
    }));

    res.json(resultado);

  } catch (err) {
    console.error("Erro ao listar chamados:", err);

    res.status(500).json({
      success: false,
      erro: err.message
    });
  }
});

/* ==========================
 ABRIR CHAMADO
========================== */

app.post("/api/chamados", async (req, res) => {
  try {
    console.log("==============================");
    console.log("NOVO CHAMADO");
    console.log(req.body);
    console.log("==============================");

    const { unidade, protocolo } = req.body;

    if (
      typeof unidade !== "string" ||
      typeof protocolo !== "string" ||
      !unidade.trim() ||
      !protocolo.trim()
    ) {
      return res.status(400).json({
        success: false,
        mensagem: "Preencha Unidade e Protocolo"
      });
    }

    const chamado = await Chamado.create({
      unidade: unidade.trim(),
      protocolo: protocolo.trim(),
      status: "Aberto"
    });

    console.log("✅ Chamado registrado:", chamado._id);

    res.json({
      success: true,
      id: chamado._id
    });

  } catch (err) {
    console.error("Erro ao salvar chamado:", err);

    res.status(500).json({
      success: false,
      erro: err.message
    });
  }
});

/* ==========================
 FECHAR CHAMADO
========================== */

app.put("/api/chamados/:id/fechar", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        mensagem: "ID inválido"
      });
    }

    const resultado = await Chamado.findByIdAndUpdate(
      req.params.id,
      {
        status: "Fechado",
        data_fechamento: new Date()
      },
      {
        new: true
      }
    );

    res.json({
      success: true,
      alterados: resultado ? 1 : 0
    });

  } catch (err) {
    console.error("Erro ao fechar chamado:", err);

    res.status(500).json({
      success: false,
      erro: err.message
    });
  }
});

/* ==========================
 DASHBOARD
========================== */

app.get("/api/dashboard", async (req, res) => {
  try {
    const total = await Chamado.countDocuments();

    const abertos = await Chamado.countDocuments({
      status: "Aberto"
    });

    const fechados = await Chamado.countDocuments({
      status: "Fechado"
    });

    res.json({
      total,
      abertos,
      fechados
    });

  } catch (err) {
    console.error("Erro no dashboard:", err);

    res.status(500).json({
      success: false,
      erro: err.message
    });
  }
});

/* ==========================
 RELATÓRIO MENSAL
========================== */

app.get("/api/relatorio/mensal", async (req, res) => {
  try {
    const agora = new Date();

    const partes = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Recife",
      year: "numeric",
      month: "numeric"
    }).formatToParts(agora);

    const ano = Number(
      partes.find((p) => p.type === "year").value
    );

    const mes = Number(
      partes.find((p) => p.type === "month").value
    );

    const inicioMes = new Date(
      Date.UTC(ano, mes - 1, 1, 3)
    );

    const fimMes = new Date(
      Date.UTC(ano, mes, 1, 3)
    );

    const chamadosMes = await Chamado.find({
      data_abertura: {
        $gte: inicioMes,
        $lt: fimMes
      }
    });

    const total = chamadosMes.length;

    const abertos = chamadosMes.filter(
      (c) => c.status === "Aberto"
    ).length;

    const fechados = chamadosMes.filter(
      (c) => c.status === "Fechado"
    ).length;

    const unidades = {};

    chamadosMes.forEach((chamado) => {
      unidades[chamado.unidade] =
        (unidades[chamado.unidade] || 0) + 1;
    });

    const ranking = Object.entries(unidades)
      .sort((a, b) => b[1] - a[1])
      .map(([unidade, total]) => ({
        unidade,
        total
      }));

    res.json({
      success: true,
      periodo:
        `${String(mes).padStart(2, "0")}/${ano}`,
      total,
      abertos,
      fechados,
      ranking
    });

  } catch (err) {
    console.error("Erro no relatório mensal:", err);

    res.status(500).json({
      success: false,
      erro: err.message
    });
  }
});

/* ==========================
 EXPORTAR EXCEL
========================== */

app.get("/api/exportar", async (req, res) => {
  try {
    const workbook = new ExcelJS.Workbook();

    const sheet = workbook.addWorksheet("Chamados");

    sheet.columns = [
      { header: "ID", key: "id", width: 28 },
      { header: "Unidade", key: "unidade", width: 25 },
      { header: "Protocolo", key: "protocolo", width: 20 },
      { header: "Status", key: "status", width: 15 },
      {
        header: "Data Abertura",
        key: "data_abertura",
        width: 25
      },
      {
        header: "Data Fechamento",
        key: "data_fechamento",
        width: 25
      }
    ];

    const chamados = await Chamado.find()
      .sort({ data_abertura: -1 });

    chamados.forEach((chamado) => {
      sheet.addRow({
        id: chamado._id.toString(),
        unidade: chamado.unidade,
        protocolo: chamado.protocolo,
        status: chamado.status,
        data_abertura: formatarDataBR(
          chamado.data_abertura
        ),
        data_fechamento: formatarDataBR(
          chamado.data_fechamento
        )
      });
    });

    sheet.getRow(1).font = {
      bold: true,
      color: { argb: "FFFFFFFF" }
    };

    sheet.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1565C0" }
    };

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );

    res.setHeader(
      "Content-Disposition",
      "attachment; filename=Chamados.xlsx"
    );

    await workbook.xlsx.write(res);

    res.end();

  } catch (err) {
    console.error("Erro ao exportar Excel:", err);

    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        erro: err.message
      });
    } else {
      res.end();
    }
  }
});

/* ==========================
 LIMPAR TESTES
========================== */

app.delete("/api/chamados/teste", async (req, res) => {
  try {
    const resultado = await Chamado.deleteMany({
      protocolo: {
        $regex: "^TESTE",
        $options: "i"
      }
    });

    res.json({
      success: true,
      removidos: resultado.deletedCount
    });

  } catch (err) {
    console.error("Erro ao limpar testes:", err);

    res.status(500).json({
      success: false,
      erro: err.message
    });
  }
});

/* ==========================
 SERVIDOR
========================== */

const PORT = process.env.PORT || 3000;

app.listen(PORT, "0.0.0.0", () => {
  console.log("==============================");
  console.log("🚀 CONTROLE DE LINKS");
  console.log(`✅ Servidor iniciado na porta ${PORT}`);
  console.log("==============================");
});