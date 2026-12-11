const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const ExcelJS = require("exceljs");

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static("public"));

/* ==========================
   MONGODB
========================== */

mongoose.connect("mongodb://127.0.0.1:27017/chamados_links");

mongoose.connection.once("open", () => {
    console.log("✅ MongoDB conectado");
});

mongoose.connection.on("error", (err) => {
    console.error("Erro MongoDB:", err);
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

    return new Date(data).toLocaleString("pt-BR");

}

/* ==========================
   STATUS
========================== */

app.get("/api/status", (req, res) => {

    res.json({
        sistema: "Controle de Links",
        status: "Online",
        data: new Date().toLocaleString("pt-BR")
    });

});

/* ==========================
   LISTAR CHAMADOS
========================== */

app.get("/api/chamados", async (req, res) => {

    try {

        const chamados = await Chamado.find()
            .sort({ data_abertura: -1 });

        const resultado = chamados.map(chamado => ({
            id: chamado._id,
            unidade: chamado.unidade,
            protocolo: chamado.protocolo,
            status: chamado.status,
            data_abertura: formatarDataBR(chamado.data_abertura),
            data_fechamento: formatarDataBR(chamado.data_fechamento)
        }));

        res.json(resultado);

    } catch (err) {

        console.error(err);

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

        console.log("================================");
        console.log("NOVO CHAMADO");
        console.log(req.body);
        console.log("================================");

        const { unidade, protocolo } = req.body;

        if (!unidade || !protocolo) {

            return res.status(400).json({
                success: false,
                mensagem: "Preencha Unidade e Protocolo"
            });

        }

        const chamado = await Chamado.create({
            unidade,
            protocolo,
            status: "Aberto"
        });

        res.json({
            success: true,
            id: chamado._id
        });

    } catch (err) {

        console.error("Erro ao salvar:", err);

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

        const resultado =
            await Chamado.findByIdAndUpdate(
                req.params.id,
                {
                    status: "Fechado",
                    data_fechamento: new Date()
                }
            );

        res.json({
            success: true,
            alterados: resultado ? 1 : 0
        });

    } catch (err) {

        console.error(err);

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

        const total =
            await Chamado.countDocuments();

        const abertos =
            await Chamado.countDocuments({
                status: "Aberto"
            });

        const fechados =
            await Chamado.countDocuments({
                status: "Fechado"
            });

        res.json({
            total,
            abertos,
            fechados
        });

    } catch (err) {

        console.error(err);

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

        const inicioMes = new Date(
            agora.getFullYear(),
            agora.getMonth(),
            1
        );

        const fimMes = new Date(
            agora.getFullYear(),
            agora.getMonth() + 1,
            1
        );

        const chamadosMes = await Chamado.find({
            data_abertura: {
                $gte: inicioMes,
                $lt: fimMes
            }
        });

        const total = chamadosMes.length;

        const abertos = chamadosMes.filter(
            c => c.status === "Aberto"
        ).length;

        const fechados = chamadosMes.filter(
            c => c.status === "Fechado"
        ).length;

        const unidades = {};

        chamadosMes.forEach(chamado => {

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
                `${String(
                    agora.getMonth() + 1
                ).padStart(2, "0")}/${agora.getFullYear()}`,
            total,
            abertos,
            fechados,
            ranking
        });

    } catch (err) {

        console.error(err);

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
            { header: "Data Abertura", key: "data_abertura", width: 25 },
            { header: "Data Fechamento", key: "data_fechamento", width: 25 }
        ];

        const chamados = await Chamado.find()
            .sort({ data_abertura: -1 });

        chamados.forEach(chamado => {

            sheet.addRow({
                id: chamado._id.toString(),
                unidade: chamado.unidade,
                protocolo: chamado.protocolo,
                status: chamado.status,
                data_abertura:
                    formatarDataBR(
                        chamado.data_abertura
                    ),
                data_fechamento:
                    formatarDataBR(
                        chamado.data_fechamento
                    )
            });

        });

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

        console.error(err);

        res.status(500).json({
            success: false,
            erro: err.message
        });

    }

});

/* ==========================
   LIMPAR TESTES
========================== */

app.delete("/api/chamados/teste", async (req, res) => {

    try {

        const resultado =
            await Chamado.deleteMany({
                protocolo: {
                    $regex: "^TESTE",
                    $options: "i"
                }
            });

        res.json({
            success: true,
            removidos:
                resultado.deletedCount
        });

    } catch (err) {

        console.error(err);

        res.status(500).json({
            success: false,
            erro: err.message
        });

    }

});

/* ==========================
   SERVIDOR
========================== */

const PORT = 3000;

app.listen(PORT, () => {

    console.log(
        `🚀 Servidor iniciado em http://localhost:${PORT}`
    );

});