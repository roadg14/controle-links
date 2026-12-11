const API = "/api";

const form = document.getElementById("form");
const tabela = document.getElementById("tabela");

const total = document.getElementById("total");
const abertos = document.getElementById("abertos");
const fechados = document.getElementById("fechados");

const unidade = document.getElementById("unidade");
const protocolo = document.getElementById("protocolo");

let chart = null;

/* ==========================
   CORES DAS UNIDADES
========================== */

const coresUnidades = {
    "Recife": "#3b82f6",
    "Rio Mar": "#10b981",
    "Casa Amarela": "#f59e0b",
    "São Lourenço": "#ef4444",
    "Piedade": "#8b5cf6",
    "Caruaru": "#06b6d4",
    "Arcoverde": "#84cc16",
    "Serra Talhada": "#ec4899",
    "Buíque": "#f97316",
    "Belo Jardim": "#14b8a6",
    "Triunfo": "#6366f1",
    "Guadalupe": "#eab308",
    "Garanhuns": "#22c55e",
    "Surubim": "#0ea5e9",
    "Floresta": "#d946ef",
    "Bodocó": "#a855f7",
    "Petrolina": "#dc2626",
    "Araripina": "#65a30d",
    "Santa Rita": "#0891b2"
};

/* ==========================
   DASHBOARD
========================== */

async function carregarDashboard() {
    try {
        const resposta = await fetch(`${API}/dashboard`);
        const dados = await resposta.json();

        total.textContent = dados.total || 0;
        abertos.textContent = dados.abertos || 0;
        fechados.textContent = dados.fechados || 0;
    } catch (erro) {
        console.error("Erro ao carregar dashboard:", erro);
    }
}

/* ==========================
   CHAMADOS
========================== */

async function carregarChamados() {
    try {
        const resposta = await fetch(`${API}/chamados`);
        const chamados = await resposta.json();

        tabela.innerHTML = "";

        chamados.forEach((chamado) => {

            const linha = document.createElement("tr");

            linha.innerHTML = `
                <td>${chamado.id}</td>
                <td>${chamado.unidade}</td>
                <td>${chamado.protocolo}</td>

                <td class="${chamado.status === "Aberto"
                    ? "status-aberto"
                    : "status-fechado"}">
                    ${chamado.status}
                </td>

                <td>${chamado.data_abertura}</td>

                <td>
                    ${
                        chamado.status === "Aberto"
                        ? `<button onclick="fecharChamado('${chamado.id}')">
                                ✅ Fechar
                           </button>`
                        : "✔"
                    }
                </td>
            `;

            tabela.appendChild(linha);
        });

        criarGrafico(chamados);
        criarCardsUnidades(chamados);

    } catch (erro) {
        console.error("Erro ao carregar chamados:", erro);
    }
}

/* ==========================
   ABRIR CHAMADO
========================== */

form.addEventListener("submit", async (e) => {

    e.preventDefault();

    const chamado = {
        unidade: unidade.value,
        protocolo: protocolo.value
    };

    try {

        const resposta = await fetch(`${API}/chamados`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(chamado)
        });

        const resultado = await resposta.json();

        if (resultado.success) {

            form.reset();

            await carregarDashboard();
            await carregarChamados();

        } else {

            alert(
                resultado.mensagem ||
                resultado.erro ||
                "Erro ao salvar"
            );

        }

    } catch (erro) {

        console.error("Erro ao registrar chamado:", erro);
        alert("Erro ao registrar chamado.");

    }

});

/* ==========================
   FECHAR CHAMADO
========================== */

async function fecharChamado(id) {

    try {

        const resposta = await fetch(
            `${API}/chamados/${id}/fechar`,
            {
                method: "PUT"
            }
        );

        const resultado = await resposta.json();

        if (resultado.success) {

            await carregarDashboard();
            await carregarChamados();

        }

    } catch (erro) {

        console.error("Erro ao fechar chamado:", erro);

    }

}

/* ==========================
   EXPORTAR
========================== */

function exportar() {
    window.location.href = `${API}/exportar`;
}

/* ==========================
   GRÁFICO
========================== */

function criarGrafico(chamados) {

    const canvas = document.getElementById("grafico");

    if (!canvas) return;

    const ctx = canvas.getContext("2d");

    if (chart) {
        chart.destroy();
    }

    const contagem = {};

    chamados.forEach((chamado) => {

        contagem[chamado.unidade] =
            (contagem[chamado.unidade] || 0) + 1;

    });

    const labels = Object.keys(contagem);
    const valores = Object.values(contagem);

    const cores = labels.map(
        unidade => coresUnidades[unidade] || "#64748b"
    );

    chart = new Chart(ctx, {
        type: "bar",

        data: {
            labels,
            datasets: [{
                label: "Chamados por Unidade",
                data: valores,
                backgroundColor: cores,
                borderRadius: 10
            }]
        },

        options: {
            responsive: true,
            maintainAspectRatio: false,

            plugins: {
                legend: {
                    display: false
                }
            },

            scales: {
                x: {
                    ticks: {
                        color: "#ffffff",
                        autoSkip: false,
                        font: {
                            size: 18,
                            weight: "bold"
                        }
                    }
                },

                y: {
                    beginAtZero: true,
                    ticks: {
                        color: "#ffffff",
                        stepSize: 1,
                        font: {
                            size: 16,
                            weight: "bold"
                        }
                    }
                }
            }
        }
    });

}

/* ==========================
   CARDS POR UNIDADE
========================== */

function criarCardsUnidades(chamados) {

    const container =
        document.getElementById("cardsUnidades");

    if (!container) return;

    container.innerHTML = "";

    const contagem = {};

    chamados.forEach((chamado) => {

        contagem[chamado.unidade] =
            (contagem[chamado.unidade] || 0) + 1;

    });

    Object.keys(contagem)
        .sort()
        .forEach((nomeUnidade) => {

            const card =
                document.createElement("div");

            card.className = "card-unidade";

            card.style.background =
                coresUnidades[nomeUnidade] || "#334155";

            card.innerHTML = `
                <h3>${nomeUnidade}</h3>
                <p>${contagem[nomeUnidade]}</p>
            `;

            container.appendChild(card);

        });

}

/* ==========================
   INICIALIZAÇÃO
========================== */

carregarDashboard();
carregarChamados();